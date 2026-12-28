-- A recepção pode descer um grupo uma posição.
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

  elsif p_acao = 'descer' then
    if v.status <> 'aguardando' then return 'mudou'; end if;
    -- Passa para logo depois do próximo grupo aguardando. Não conta ausência nem chama o cliente.
    select * into v_depois from public.fila_entradas q
     where q.estabelecimento_id = p_estab and q.status = 'aguardando' and q.ordem > v.ordem
     order by q.ordem, q.criado_em limit 1;
    if not found then return 'ultimo'; end if;
    select min(q.ordem) into v_seguinte from public.fila_entradas q
     where q.estabelecimento_id = p_estab and q.status in ('pendente', 'aguardando', 'chamado') and q.ordem > v_depois.ordem;
    v_ordem := case when v_seguinte is null then v_depois.ordem + 0.5 else (v_depois.ordem + v_seguinte) / 2 end;
    update public.fila_entradas set ordem = v_ordem, desfazer = v_antes where id = v.id;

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
