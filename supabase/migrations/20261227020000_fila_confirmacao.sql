-- Quem entra pelo QR fica "pendente" até a recepção confirmar. A entrada também passa a guardar o aniversário (dia e mês).
alter table public.fila_entradas drop constraint fila_entradas_status_check;
alter table public.fila_entradas add constraint fila_entradas_status_check
  check (status in ('pendente', 'aguardando', 'chamado', 'sentado', 'desistiu', 'removido'));

drop index public.fila_uma_ativa_por_cliente;
create unique index fila_uma_ativa_por_cliente on public.fila_entradas (estabelecimento_id, cliente_id)
  where status in ('pendente', 'aguardando', 'chamado') and cliente_id is not null;

drop function public.fila_entrar(uuid, text, text, int, text, text, boolean, text, timestamptz);
create function public.fila_entrar(
  p_estab uuid, p_nome text, p_whatsapp text, p_pessoas int, p_token text, p_origem text,
  p_aceita boolean default false, p_codigo text default null, p_agora timestamptz default now(),
  p_dia int default null, p_mes int default null
)
returns table (situacao text, entrada_id uuid)
language plpgsql set search_path = ''
as $$
#variable_conflict use_column
declare
  f public.fila_config;
  v_cliente uuid;
  v_entrada uuid;
begin
  select * into f from public.fila_travar(p_estab);
  if not found then return query select 'desligado', null::uuid; return; end if;
  if not f.aberta then return query select 'fechada', null::uuid; return; end if;
  if p_nome is null or char_length(p_nome) not between 2 and 80
     or p_pessoas is null or p_pessoas not between 1 and f.max_pessoas
     or p_origem not in ('qr', 'manual')
     or (p_origem = 'qr' and p_whatsapp is null) then
    return query select 'invalido', null::uuid; return;
  end if;
  if p_origem = 'qr' and f.exigir_codigo and p_codigo is distinct from public.fila_codigo_do_dia(p_estab, p_agora) then
    return query select 'codigo', null::uuid; return;
  end if;

  -- Recusado não muda nada: nem o consentimento de quem já está na fila.
  if exists (select 1 from public.fila_entradas q join public.clientes c on c.id = q.cliente_id
              where q.estabelecimento_id = p_estab and c.whatsapp = p_whatsapp and q.status in ('pendente', 'aguardando', 'chamado')) then
    return query select 'ja_na_fila', null::uuid; return;
  end if;

  if p_whatsapp is not null then
    insert into public.clientes as c (estabelecimento_id, nome, whatsapp, aniversario_dia, aniversario_mes, aceita_promocoes, consentimento_em)
    values (p_estab, p_nome, p_whatsapp, p_dia, p_mes, p_aceita, case when p_aceita then p_agora end)
    on conflict (estabelecimento_id, whatsapp) do update set
      -- Só completa o que faltava.
      aniversario_dia = coalesce(c.aniversario_dia, excluded.aniversario_dia),
      aniversario_mes = case when c.aniversario_dia is null then excluded.aniversario_mes else c.aniversario_mes end,
      aceita_promocoes = c.aceita_promocoes or excluded.aceita_promocoes,
      consentimento_em = case when c.aceita_promocoes then c.consentimento_em else excluded.consentimento_em end
    returning c.id into v_cliente;
  end if;

  -- Pelo QR, a recepção confirma antes; a ordem já fica a da inscrição.
  insert into public.fila_entradas (estabelecimento_id, cliente_id, nome, pessoas, token, origem, status, criado_em, ordem)
  values (p_estab, v_cliente, p_nome, p_pessoas, p_token, p_origem, case when p_origem = 'qr' then 'pendente' else 'aguardando' end, p_agora,
          coalesce((select max(q.ordem) from public.fila_entradas q where q.estabelecimento_id = p_estab), 0) + 1)
  returning id into v_entrada;
  return query select 'ok', v_entrada;
end;
$$;

revoke execute on function public.fila_entrar(uuid, text, text, int, text, text, boolean, text, timestamptz, int, int) from public, anon, authenticated;
grant execute on function public.fila_entrar(uuid, text, text, int, text, text, boolean, text, timestamptz, int, int) to service_role;

create or replace function public.fila_acao(
  p_estab uuid, p_entrada uuid, p_acao text, p_por text, p_agora timestamptz default now()
)
returns text language plpgsql set search_path = ''
as $$
declare
  f public.fila_config;
  v public.fila_entradas;
  c public.fila_chamadas;
  v_depois public.fila_entradas;
  v_seguinte numeric;
  v_ordem numeric;
  v_antes jsonb;
begin
  select * into f from public.fila_travar(p_estab);
  if not found then return 'desligado'; end if;
  select * into v from public.fila_entradas q where q.id = p_entrada and q.estabelecimento_id = p_estab for update;
  if not found then return 'nao_encontrado'; end if;
  select * into c from public.fila_chamadas x where x.entrada_id = v.id and x.resultado is null;
  v_antes := jsonb_build_object('acao', p_acao, 'status', v.status, 'ordem', v.ordem, 'ausencias', v.ausencias,
                                'chamada', c.id, 'em', p_agora);

  if p_acao = 'confirmar' then
    if v.status <> 'pendente' then return 'mudou'; end if;
    update public.fila_entradas set status = 'aguardando', desfazer = null where id = v.id;

  elsif p_acao = 'chamar' then
    if v.status <> 'aguardando' then return 'mudou'; end if;
    update public.fila_entradas set status = 'chamado', desfazer = null where id = v.id;
    insert into public.fila_chamadas (entrada_id, chamado_por, chamado_em, prazo_em)
    values (v.id, p_por, p_agora, p_agora + make_interval(mins => f.prazo_min));

  elsif p_acao = 'mais_tempo' then
    if v.status <> 'chamado' then return 'mudou'; end if;
    if c.extra_usado then return 'ja_usado'; end if;
    -- Com o prazo vencido, o tempo extra conta a partir de agora.
    update public.fila_chamadas
       set prazo_em = greatest(prazo_em, p_agora) + make_interval(mins => f.extra_min), extra_usado = true
     where id = c.id;

  elsif p_acao = 'chegou' then
    if v.status <> 'chamado' then return 'mudou'; end if;
    update public.fila_chamadas set resultado = 'chegou', encerrada_em = p_agora where id = c.id;
    update public.fila_entradas set status = 'sentado', encerrado_em = p_agora, desfazer = v_antes where id = v.id;

  elsif p_acao = 'nao_veio' then
    if v.status <> 'chamado' then return 'mudou'; end if;
    -- Cai uma posição: vai para logo depois do próximo grupo aguardando que estava atrás dele.
    v_ordem := v.ordem;
    select * into v_depois from public.fila_entradas q
     where q.estabelecimento_id = p_estab and q.status = 'aguardando' and q.ordem > v.ordem
     order by q.ordem, q.criado_em limit 1;
    if found then
      select min(q.ordem) into v_seguinte from public.fila_entradas q
       where q.estabelecimento_id = p_estab and q.status in ('pendente', 'aguardando', 'chamado') and q.ordem > v_depois.ordem;
      v_ordem := case when v_seguinte is null then v_depois.ordem + 0.5 else (v_depois.ordem + v_seguinte) / 2 end;
    end if;
    update public.fila_chamadas set resultado = 'nao_veio', encerrada_em = p_agora where id = c.id;
    update public.fila_entradas
       set status = 'aguardando', ordem = v_ordem, ausencias = ausencias + 1, desfazer = v_antes
     where id = v.id;

  elsif p_acao = 'remover' then
    if v.status not in ('pendente', 'aguardando', 'chamado') then return 'mudou'; end if;
    update public.fila_chamadas set resultado = 'removido', encerrada_em = p_agora where id = c.id;
    update public.fila_entradas set status = 'removido', encerrado_em = p_agora, desfazer = v_antes where id = v.id;

  elsif p_acao = 'desfazer' then
    -- A tela oferece por alguns segundos; a folga cobre a rede lenta.
    if v.desfazer is null or (v.desfazer ->> 'em')::timestamptz < p_agora - interval '15 seconds' then
      return 'tarde';
    end if;
    -- O mesmo WhatsApp pode já ter entrado de novo.
    if v.cliente_id is not null and (v.desfazer ->> 'status') in ('pendente', 'aguardando', 'chamado') and exists (
         select 1 from public.fila_entradas q
          where q.estabelecimento_id = p_estab and q.cliente_id = v.cliente_id and q.id <> v.id
            and q.status in ('pendente', 'aguardando', 'chamado')) then
      return 'ja_na_fila';
    end if;
    update public.fila_entradas set
      status = v.desfazer ->> 'status',
      ordem = (v.desfazer ->> 'ordem')::numeric,
      ausencias = (v.desfazer ->> 'ausencias')::int,
      encerrado_em = null,
      desfazer = null
     where id = v.id;
    update public.fila_chamadas set resultado = null, encerrada_em = null where id = (v.desfazer ->> 'chamada')::uuid;

  else
    return 'invalido';
  end if;
  return 'ok';
end;
$$;

create or replace function public.fila_encerrar_todos(p_estab uuid, p_agora timestamptz default now())
returns int language plpgsql set search_path = ''
as $$
declare v_total int;
begin
  perform 1 from public.fila_travar(p_estab);
  if not found then return 0; end if;
  update public.fila_chamadas c set resultado = 'removido', encerrada_em = p_agora
    from public.fila_entradas q
   where q.id = c.entrada_id and q.estabelecimento_id = p_estab and c.resultado is null;
  update public.fila_entradas set status = 'removido', encerrado_em = p_agora, desfazer = null
   where estabelecimento_id = p_estab and status in ('pendente', 'aguardando', 'chamado');
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

create or replace function public.fila_cliente(p_token text, p_acao text, p_agora timestamptz default now())
returns text language plpgsql set search_path = ''
as $$
declare
  v public.fila_entradas;
  v_estab uuid;
begin
  select q.estabelecimento_id into v_estab from public.fila_entradas q where q.token = p_token;
  if not found then return 'nao_encontrado'; end if;
  perform 1 from public.fila_travar(v_estab);
  if not found then return 'desligado'; end if;
  select * into v from public.fila_entradas q where q.token = p_token for update;

  if p_acao in ('visto', 'vindo') then
    if v.status <> 'chamado' then return 'mudou'; end if;
    -- "Estou indo" avisa o funcionário, mas não para o relógio.
    update public.fila_chamadas
       set visto_em = coalesce(visto_em, p_agora),
           vindo_em = case when p_acao = 'vindo' then coalesce(vindo_em, p_agora) else vindo_em end
     where entrada_id = v.id and resultado is null;
  elsif p_acao = 'desistir' then
    if v.status not in ('pendente', 'aguardando', 'chamado') then return 'mudou'; end if;
    update public.fila_chamadas set resultado = 'desistiu', encerrada_em = p_agora where entrada_id = v.id and resultado is null;
    update public.fila_entradas set status = 'desistiu', encerrado_em = p_agora, desfazer = null where id = v.id;
  else
    return 'invalido';
  end if;
  return 'ok';
end;
$$;

create or replace function public.fila_painel(p_estab uuid, p_agora timestamptz default now())
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'agora', p_agora, 'aberta', f.aberta, 'ausencias_limite', f.ausencias_limite,
    'grupos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'nome', q.nome, 'pessoas', q.pessoas, 'status', q.status, 'ausencias', q.ausencias,
               'entrou_em', q.criado_em, 'tem_whatsapp', q.cliente_id is not null,
               'chamado_em', c.chamado_em, 'prazo_em', c.prazo_em, 'extra_usado', c.extra_usado,
               'visto_em', c.visto_em, 'vindo_em', c.vindo_em)
             order by (q.status = 'chamado') desc, q.ordem, q.criado_em)
        from public.fila_entradas q
        left join public.fila_chamadas c on c.entrada_id = q.id and c.resultado is null
       where q.estabelecimento_id = f.estabelecimento_id and q.status in ('pendente', 'aguardando', 'chamado')), '[]'::jsonb))
    from public.fila_config f
    join public.estabelecimentos e on e.id = f.estabelecimento_id and e.ativo
   where f.estabelecimento_id = p_estab and f.modulo_ativo
$$;

create or replace function public.juntar_clientes(p_estab uuid, p_manter uuid, p_remover uuid[], p_por text)
returns text
language plpgsql set search_path = ''
as $$
declare
  r public.clientes;
  v_removidos jsonb := '[]'::jsonb;
begin
  if p_remover is null or cardinality(p_remover) = 0 or cardinality(p_remover) > 10 or p_manter = any (p_remover) then
    return 'invalido';
  end if;
  -- Todos precisam existir e ser deste restaurante.
  perform 1 from public.clientes c where c.id = p_manter and c.estabelecimento_id = p_estab for update;
  if not found then return 'invalido'; end if;
  if (select count(*) from public.clientes c where c.id = any (p_remover) and c.estabelecimento_id = p_estab)
     <> (select count(distinct x) from unnest(p_remover) x) then
    return 'invalido';
  end if;

  for r in select * from public.clientes c where c.id = any (p_remover) order by c.criado_em for update loop
    v_removidos := v_removidos || jsonb_build_object('id', r.id, 'nome', r.nome, 'final_whatsapp', right(r.whatsapp, 4));

    -- Quem usava o celular do cadastro removido passa a ser reconhecido como o mantido.
    update public.aparelhos set cliente_id = p_manter where cliente_id = r.id;
    update public.toques set cliente_id = p_manter where cliente_id = r.id;

    -- 1 carimbo por dia: se os dois têm carimbo no mesmo dia, fica o do cadastro mantido.
    delete from public.carimbos k
     where k.cliente_id = r.id
       and exists (select 1 from public.carimbos k2 where k2.cliente_id = p_manter and k2.dia = k.dia);
    update public.carimbos set cliente_id = p_manter where cliente_id = r.id;

    update public.resgates set cliente_id = p_manter where cliente_id = r.id;

    -- Só pode haver um pedido pendente por cliente.
    update public.pedidos_carimbo set status = 'expirado' where cliente_id = r.id and status = 'pendente';
    update public.pedidos_carimbo set cliente_id = p_manter where cliente_id = r.id;

    delete from public.promocao_envios e
     where e.cliente_id = r.id
       and exists (select 1 from public.promocao_envios e2 where e2.cliente_id = p_manter and e2.promocao_id = e.promocao_id);
    update public.promocao_envios set cliente_id = p_manter where cliente_id = r.id;

    -- O mantido completa o que faltava (aniversário, consentimento), sem trocar o que já tinha.
    update public.clientes c set
      aniversario_dia  = coalesce(c.aniversario_dia, r.aniversario_dia),
      aniversario_mes  = case when c.aniversario_dia is null then r.aniversario_mes else c.aniversario_mes end,
      aceita_promocoes = c.aceita_promocoes or r.aceita_promocoes,
      consentimento_em = case when c.aceita_promocoes then c.consentimento_em
                              when r.aceita_promocoes then r.consentimento_em
                              else c.consentimento_em end
     where c.id = p_manter;

    -- Fila: se os dois estão ativos, sai o grupo do cadastro removido; o histórico passa para o mantido.
    update public.fila_chamadas h set resultado = 'removido', encerrada_em = now()
      from public.fila_entradas q
     where q.id = h.entrada_id and h.resultado is null and q.cliente_id = r.id
       and exists (select 1 from public.fila_entradas m where m.cliente_id = p_manter and m.status in ('pendente', 'aguardando', 'chamado'));
    update public.fila_entradas q set status = 'removido', encerrado_em = now(), desfazer = null
     where q.cliente_id = r.id and q.status in ('pendente', 'aguardando', 'chamado')
       and exists (select 1 from public.fila_entradas m where m.cliente_id = p_manter and m.status in ('pendente', 'aguardando', 'chamado'));
    update public.fila_entradas set cliente_id = p_manter where cliente_id = r.id;

    delete from public.clientes where id = r.id;
  end loop;

  insert into public.juncoes_clientes (estabelecimento_id, mantido_id, removidos, feito_por)
  values (p_estab, p_manter, v_removidos, p_por);

  -- Com os carimbos somados o cartão pode ter completado: gera o código do prêmio.
  perform public.codigo_do_premio(p_manter);
  return 'ok';
end;
$$;
