-- Módulo "Fila Digital": lista de espera, vendido como adicional e desligado por padrão.
-- Só o servidor Next.js (service_role) lê e grava. Toda regra fica nas funções abaixo, que travam a linha do
-- restaurante em fila_config: duas ações ao mesmo tempo na mesma fila acontecem uma depois da outra.

create table public.fila_config (
  estabelecimento_id     uuid primary key references public.estabelecimentos on delete cascade,
  modulo_ativo           boolean not null default false,  -- só o admin da plataforma muda
  aberta                 boolean not null default false,
  prazo_min              int not null default 5  check (prazo_min between 1 and 60),
  extra_min              int not null default 3  check (extra_min between 1 and 30),
  ausencias_limite       int not null default 2  check (ausencias_limite between 1 and 10),
  max_pessoas            int not null default 20 check (max_pessoas between 1 and 50),
  exigir_codigo          boolean not null default false,
  codigo_dia             text,
  codigo_data            date,
  canal_app              boolean not null default true,
  canal_whatsapp_manual  boolean not null default true,
  canal_whatsapp_api     boolean not null default false
);

create table public.fila_entradas (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  cliente_id          uuid,  -- nulo no cadastro manual sem WhatsApp
  nome                text not null check (char_length(nome) between 2 and 80),
  pessoas             int not null check (pessoas between 1 and 50),
  token               text not null unique check (char_length(token) >= 32),
  status              text not null default 'aguardando'
                      check (status in ('aguardando', 'chamado', 'sentado', 'desistiu', 'removido')),
  ordem               numeric not null,  -- chave de ordenação; a posição é sempre calculada
  ausencias           int not null default 0,
  origem              text not null check (origem in ('qr', 'manual')),
  criado_em           timestamptz not null default now(),
  encerrado_em        timestamptz,
  desfazer            jsonb,  -- como estava antes da última ação que pode ser desfeita
  foreign key (cliente_id, estabelecimento_id)
    references public.clientes (id, estabelecimento_id) on delete set null (cliente_id)
);
create unique index fila_uma_ativa_por_cliente on public.fila_entradas (estabelecimento_id, cliente_id)
  where status in ('aguardando', 'chamado') and cliente_id is not null;
create index on public.fila_entradas (estabelecimento_id, status, ordem);

create table public.fila_chamadas (
  id            uuid primary key default gen_random_uuid(),
  entrada_id    uuid not null references public.fila_entradas on delete cascade,
  chamado_por   text not null,  -- id do garçom ou 'dono'
  chamado_em    timestamptz not null,
  prazo_em      timestamptz not null,
  extra_usado   boolean not null default false,
  visto_em      timestamptz,
  vindo_em      timestamptz,
  resultado     text check (resultado in ('chegou', 'nao_veio', 'desistiu', 'removido')),
  encerrada_em  timestamptz
);
-- Só uma chamada em aberto por grupo.
create unique index fila_uma_chamada_aberta on public.fila_chamadas (entrada_id) where resultado is null;
create index on public.fila_chamadas (entrada_id, chamado_em desc);

create table public.fila_avisos (
  id          uuid primary key default gen_random_uuid(),
  chamada_id  uuid not null references public.fila_chamadas on delete cascade,
  canal       text not null check (canal in ('app', 'whatsapp_manual', 'whatsapp_api')),
  status      text not null check (status in ('enviado', 'visto', 'aberto', 'erro')),
  criado_em   timestamptz not null default now(),
  erro        text
);
create index on public.fila_avisos (chamada_id);

alter table public.fila_config   enable row level security;
alter table public.fila_entradas enable row level security;
alter table public.fila_chamadas enable row level security;
alter table public.fila_avisos   enable row level security;
revoke all on public.fila_config, public.fila_entradas, public.fila_chamadas, public.fila_avisos from anon, authenticated;
grant select, insert, update, delete on public.fila_config, public.fila_entradas, public.fila_chamadas, public.fila_avisos to service_role;

-- Trava a fila do restaurante. Sem linha devolvida = módulo desligado ou restaurante inativo.
create function public.fila_travar(p_estab uuid)
returns setof public.fila_config language sql set search_path = ''
as $$
  select f.* from public.fila_config f
    join public.estabelecimentos e on e.id = f.estabelecimento_id and e.ativo
   where f.estabelecimento_id = p_estab and f.modulo_ativo
     for update of f
$$;

-- Código do dia (no fuso do restaurante): nasce na primeira consulta de cada dia.
create function public.fila_codigo_do_dia(p_estab uuid, p_agora timestamptz default now())
returns text language plpgsql set search_path = ''
as $$
declare
  f public.fila_config;
  v_hoje date;
begin
  select * into f from public.fila_travar(p_estab);
  if not found then return null; end if;
  select (p_agora at time zone e.fuso)::date into v_hoje from public.estabelecimentos e where e.id = p_estab;
  if f.codigo_data is distinct from v_hoje then
    f.codigo_dia := lpad(floor(random() * 10000)::int::text, 4, '0');
    update public.fila_config set codigo_dia = f.codigo_dia, codigo_data = v_hoje where estabelecimento_id = p_estab;
  end if;
  return f.codigo_dia;
end;
$$;

create function public.fila_abrir(p_estab uuid, p_aberta boolean)
returns text language plpgsql set search_path = ''
as $$
begin
  perform 1 from public.fila_travar(p_estab);
  if not found then return 'desligado'; end if;
  update public.fila_config set aberta = p_aberta where estabelecimento_id = p_estab;
  return 'ok';
end;
$$;

-- Entra na fila. O cadastro do cliente é o mesmo da fidelidade, mas nada dele volta para quem digitou o número,
-- nenhum aparelho é ligado a ele e o nome já guardado não muda.
create function public.fila_entrar(
  p_estab uuid, p_nome text, p_whatsapp text, p_pessoas int, p_token text, p_origem text,
  p_aceita boolean default false, p_codigo text default null, p_agora timestamptz default now()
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

  if p_whatsapp is not null then
    insert into public.clientes as c (estabelecimento_id, nome, whatsapp, aceita_promocoes, consentimento_em)
    values (p_estab, p_nome, p_whatsapp, p_aceita, case when p_aceita then p_agora end)
    on conflict (estabelecimento_id, whatsapp) do update set
      aceita_promocoes = c.aceita_promocoes or excluded.aceita_promocoes,
      consentimento_em = case when c.aceita_promocoes then c.consentimento_em else excluded.consentimento_em end
    returning c.id into v_cliente;

    if exists (select 1 from public.fila_entradas q
                where q.estabelecimento_id = p_estab and q.cliente_id = v_cliente and q.status in ('aguardando', 'chamado')) then
      return query select 'ja_na_fila', null::uuid; return;
    end if;
  end if;

  insert into public.fila_entradas (estabelecimento_id, cliente_id, nome, pessoas, token, origem, criado_em, ordem)
  values (p_estab, v_cliente, p_nome, p_pessoas, p_token, p_origem, p_agora,
          coalesce((select max(q.ordem) from public.fila_entradas q where q.estabelecimento_id = p_estab), 0) + 1)
  returning id into v_entrada;
  return query select 'ok', v_entrada;
end;
$$;

-- Ações do funcionário: chamar, chegou, nao_veio, remover, mais_tempo, desfazer.
create function public.fila_acao(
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

  if p_acao = 'chamar' then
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
       where q.estabelecimento_id = p_estab and q.status in ('aguardando', 'chamado') and q.ordem > v_depois.ordem;
      v_ordem := case when v_seguinte is null then v_depois.ordem + 0.5 else (v_depois.ordem + v_seguinte) / 2 end;
    end if;
    update public.fila_chamadas set resultado = 'nao_veio', encerrada_em = p_agora where id = c.id;
    update public.fila_entradas
       set status = 'aguardando', ordem = v_ordem, ausencias = ausencias + 1, desfazer = v_antes
     where id = v.id;

  elsif p_acao = 'remover' then
    if v.status not in ('aguardando', 'chamado') then return 'mudou'; end if;
    update public.fila_chamadas set resultado = 'removido', encerrada_em = p_agora where id = c.id;
    update public.fila_entradas set status = 'removido', encerrado_em = p_agora, desfazer = v_antes where id = v.id;

  elsif p_acao = 'desfazer' then
    -- A tela oferece por alguns segundos; a folga cobre a rede lenta.
    if v.desfazer is null or (v.desfazer ->> 'em')::timestamptz < p_agora - interval '15 seconds' then
      return 'tarde';
    end if;
    -- O mesmo WhatsApp pode já ter entrado de novo.
    if v.cliente_id is not null and (v.desfazer ->> 'status') in ('aguardando', 'chamado') and exists (
         select 1 from public.fila_entradas q
          where q.estabelecimento_id = p_estab and q.cliente_id = v.cliente_id and q.id <> v.id
            and q.status in ('aguardando', 'chamado')) then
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

-- Botão "Encerrar todos", para não sobrar grupo de um dia para o outro. Nunca roda sozinho.
create function public.fila_encerrar_todos(p_estab uuid, p_agora timestamptz default now())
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
   where estabelecimento_id = p_estab and status in ('aguardando', 'chamado');
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

-- Ações do próprio cliente, identificado só pelo token do link: visto, vindo, desistir.
create function public.fila_cliente(p_token text, p_acao text, p_agora timestamptz default now())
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
    if v.status not in ('aguardando', 'chamado') then return 'mudou'; end if;
    update public.fila_chamadas set resultado = 'desistiu', encerrada_em = p_agora where entrada_id = v.id and resultado is null;
    update public.fila_entradas set status = 'desistiu', encerrado_em = p_agora, desfazer = null where id = v.id;
  else
    return 'invalido';
  end if;
  return 'ok';
end;
$$;

-- O que a página do cliente mostra: só a própria entrada. Nulo se o link não existe ou o módulo está desligado.
create function public.fila_estado(p_token text, p_agora timestamptz default now())
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'status', q.status, 'pessoas', q.pessoas, 'entrou_em', q.criado_em, 'ausencias', q.ausencias, 'agora', p_agora,
    'posicao', case when q.status = 'aguardando' then 1 + (
       select count(*) from public.fila_entradas o
        where o.estabelecimento_id = q.estabelecimento_id and o.status = 'aguardando'
          and (o.ordem, o.criado_em) < (q.ordem, q.criado_em)) end,
    'chamada', (select jsonb_build_object('id', c.id, 'prazo_em', c.prazo_em, 'vindo', c.vindo_em is not null)
                  from public.fila_chamadas c where c.entrada_id = q.id and c.resultado is null))
    from public.fila_entradas q
    join public.fila_config f on f.estabelecimento_id = q.estabelecimento_id and f.modulo_ativo
    join public.estabelecimentos e on e.id = q.estabelecimento_id and e.ativo
   where q.token = p_token
$$;

-- Painel do funcionário: os grupos ativos do restaurante, já na ordem. Nulo com o módulo desligado.
create function public.fila_painel(p_estab uuid, p_agora timestamptz default now())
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
       where q.estabelecimento_id = f.estabelecimento_id and q.status in ('aguardando', 'chamado')), '[]'::jsonb))
    from public.fila_config f
    join public.estabelecimentos e on e.id = f.estabelecimento_id and e.ativo
   where f.estabelecimento_id = p_estab and f.modulo_ativo
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'fila_travar(uuid)', 'fila_codigo_do_dia(uuid, timestamptz)', 'fila_abrir(uuid, boolean)',
    'fila_entrar(uuid, text, text, int, text, text, boolean, text, timestamptz)',
    'fila_acao(uuid, uuid, text, text, timestamptz)', 'fila_encerrar_todos(uuid, timestamptz)',
    'fila_cliente(text, text, timestamptz)', 'fila_estado(text, timestamptz)', 'fila_painel(uuid, timestamptz)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Juntar clientes duplicados passa a levar também as entradas da fila.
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
       and exists (select 1 from public.fila_entradas m where m.cliente_id = p_manter and m.status in ('aguardando', 'chamado'));
    update public.fila_entradas q set status = 'removido', encerrado_em = now(), desfazer = null
     where q.cliente_id = r.id and q.status in ('aguardando', 'chamado')
       and exists (select 1 from public.fila_entradas m where m.cliente_id = p_manter and m.status in ('aguardando', 'chamado'));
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
