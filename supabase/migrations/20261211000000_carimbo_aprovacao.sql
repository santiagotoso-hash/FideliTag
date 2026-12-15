-- Carimbo com chaveiro fixo + aprovação do garçom (CARIMBO.md).
-- A tag não prova nada: o link só cria um pedido; o carimbo nasce da aprovação.

-- O carimbo automático por UID/contador deixa de existir.
drop trigger toques_carimbar on public.toques;
drop function public.carimbar_toque();

alter table public.estabelecimentos
  add column horarios jsonb not null default '{}'::jsonb check (jsonb_typeof(horarios) = 'object'),
  add column fuso text not null default 'America/Sao_Paulo';

create table public.garcons (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  nome                text not null check (char_length(nome) between 2 and 40),
  pin_hash            text not null,
  ativo               boolean not null default true,
  erros_pin           int not null default 0,
  bloqueado_ate       timestamptz,
  criado_em           timestamptz not null default now()
);
create unique index on public.garcons (estabelecimento_id, lower(nome));

create table public.garcom_sessoes (
  token_hash  text primary key,
  garcom_id   uuid not null references public.garcons on delete cascade,
  expira_em   timestamptz not null
);

-- Tags: "garcom" passa a ser o chaveiro de carimbo, identificado por G01, G02… em cada bar.
alter table public.tags drop constraint tags_tipo_check;
alter table public.tags
  add column rotulo text check (rotulo ~ '^[A-Z0-9]{2,8}$'),
  add column garcom_id uuid references public.garcons on delete set null,
  add column ativo boolean not null default true,
  alter column codigo_curto set default substr(md5(gen_random_uuid()::text), 1, 8);

with n as (
  select id, 'G' || lpad((row_number() over (partition by estabelecimento_id order by codigo_curto))::text, 2, '0') as rotulo
    from public.tags where tipo = 'garcom'
)
update public.tags t set tipo = 'carimbo', rotulo = n.rotulo from n where t.id = n.id;

alter table public.tags
  add constraint tags_tipo_check check (tipo in ('mesa', 'balcao', 'carimbo')),
  add constraint tags_rotulo_so_no_chaveiro check ((tipo = 'carimbo') = (rotulo is not null)),
  add constraint tags_rotulo_unico unique (estabelecimento_id, rotulo);

create table public.pedidos_carimbo (
  id                  text primary key check (char_length(id) >= 32),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  tag_id              uuid not null references public.tags on delete cascade,
  tags_tentadas       uuid[] not null,
  cliente_id          uuid not null,
  mesa_numero         int,
  origem              text not null check (origem in ('chaveiro', 'pin')),
  status              text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado', 'expirado')),
  criado_em           timestamptz not null default now(),
  expira_em           timestamptz not null,
  decidido_em         timestamptz,
  decidido_por        text,  -- id do garçom ou 'dono'
  foreign key (cliente_id, estabelecimento_id) references public.clientes (id, estabelecimento_id) on delete cascade
);
create unique index pedidos_um_pendente on public.pedidos_carimbo (cliente_id) where status = 'pendente';
create index on public.pedidos_carimbo (estabelecimento_id, status, criado_em desc);

-- Um carimbo por dia, no fuso do estabelecimento: o dia passa a ser gravado.
drop index public.carimbos_um_por_dia;
alter table public.carimbos
  alter column toque_id drop not null,
  add column dia date,
  add column pedido_id text unique references public.pedidos_carimbo on delete set null,
  add column tag_id uuid references public.tags on delete set null,
  add column aprovado_por text,
  add column origem text check (origem in ('chaveiro', 'pin'));
update public.carimbos set dia = (criado_em at time zone 'America/Sao_Paulo')::date;
alter table public.carimbos alter column dia set not null;
create unique index carimbos_um_por_dia on public.carimbos (cliente_id, dia);

alter table public.resgates add column resgatado_por text;

alter table public.clientes add column codigo_premio text;
create unique index on public.clientes (estabelecimento_id, codigo_premio) where codigo_premio is not null;

-- Limite de tentativas (o servidor roda em várias instâncias, então fica no banco).
create table public.limites (
  chave   text primary key,
  inicio  timestamptz not null,
  total   int not null
);

alter table public.garcons         enable row level security;
alter table public.garcom_sessoes  enable row level security;
alter table public.pedidos_carimbo enable row level security;
alter table public.limites         enable row level security;
revoke all on public.garcons, public.garcom_sessoes, public.pedidos_carimbo, public.limites from anon, authenticated;
grant select, insert, update, delete on public.garcons, public.garcom_sessoes, public.pedidos_carimbo, public.limites to service_role;

-- O dono lê (sem o hash do PIN); gravações continuam só pelo servidor.
grant select (id, estabelecimento_id, nome, ativo, erros_pin, bloqueado_ate, criado_em) on public.garcons to authenticated;
grant select on public.pedidos_carimbo to authenticated;
grant select (garcom_id, ativo, rotulo) on public.tags to authenticated;
create policy dono_le on public.garcons
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));
create policy dono_le on public.pedidos_carimbo
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));

create or replace function public.painel_toques(p_dias int)
returns table (tipo text, mesa_numero int, hora int, total bigint)
language sql stable set search_path = ''
as $$
  select g.tipo, g.mesa_numero,
         extract(hour from t.criado_em at time zone 'America/Sao_Paulo')::int, count(*)
    from public.toques t
    join public.tags g on g.id = t.tag_id
   where g.tipo in ('mesa', 'balcao')
     and (t.motivo is null or t.motivo = 'sem_parametros')
     and t.criado_em >= now() - make_interval(days => p_dias)
   group by 1, 2, 3
$$;

create function public.carimbos_no_cartao(p_cliente uuid)
returns int language sql stable set search_path = ''
as $$
  select count(*)::int from public.carimbos k
   where k.cliente_id = p_cliente
     and k.criado_em > coalesce(
       (select max(r.criado_em) from public.resgates r where r.cliente_id = p_cliente), '-infinity')
$$;

-- Código de 4 dígitos do prêmio; só existe com o cartão completo.
create function public.codigo_do_premio(p_cliente uuid)
returns text language plpgsql set search_path = ''
as $$
declare
  v_estab uuid;
  v_codigo text;
  v_meta int;
begin
  select c.estabelecimento_id, c.codigo_premio, e.meta_fidelidade into v_estab, v_codigo, v_meta
    from public.clientes c join public.estabelecimentos e on e.id = c.estabelecimento_id
   where c.id = p_cliente for update of c;
  if not found or public.carimbos_no_cartao(p_cliente) < v_meta then
    return null;
  end if;
  while v_codigo is null loop
    v_codigo := lpad(floor(random() * 10000)::int::text, 4, '0');
    if exists (select 1 from public.clientes c where c.estabelecimento_id = v_estab and c.codigo_premio = v_codigo) then
      v_codigo := null;
    else
      update public.clientes set codigo_premio = v_codigo where id = p_cliente;
    end if;
  end loop;
  return v_codigo;
end;
$$;

create function public.expirar_pedidos(p_estab uuid, p_agora timestamptz default now())
returns void language sql set search_path = ''
as $$
  update public.pedidos_carimbo set status = 'expirado'
   where estabelecimento_id = p_estab and status = 'pendente' and expira_em <= p_agora
$$;

-- Cria o pedido ou devolve o que já está pendente. A trava no cliente resolve dois toques juntos.
create function public.criar_pedido(
  p_id text, p_tag uuid, p_cliente uuid, p_mesa int, p_origem text,
  p_agora timestamptz default now()
)
returns table (pedido_id text, situacao text)
language plpgsql set search_path = ''
as $$
#variable_conflict use_column
declare
  v_estab uuid;
  v_meta int;
  v_fuso text;
  v_pendente text;
begin
  select t.estabelecimento_id, e.meta_fidelidade, e.fuso into v_estab, v_meta, v_fuso
    from public.tags t
    join public.estabelecimentos e on e.id = t.estabelecimento_id
    join public.clientes c on c.id = p_cliente and c.estabelecimento_id = t.estabelecimento_id
   where t.id = p_tag and t.tipo = 'carimbo' and t.ativo and e.ativo
     and (t.garcom_id is null or exists (select 1 from public.garcons g where g.id = t.garcom_id and g.ativo));
  if not found then
    return query select null::text, 'desativado'; return;
  end if;

  perform 1 from public.clientes c where c.id = p_cliente for update;
  perform public.expirar_pedidos(v_estab, p_agora);

  if public.carimbos_no_cartao(p_cliente) >= v_meta then
    return query select null::text, 'completo'; return;
  end if;
  if exists (select 1 from public.carimbos k where k.cliente_id = p_cliente and k.dia = (p_agora at time zone v_fuso)::date) then
    return query select null::text, 'hoje'; return;
  end if;

  select p.id into v_pendente from public.pedidos_carimbo p where p.cliente_id = p_cliente and p.status = 'pendente';
  if found then
    -- Encostou no chaveiro de outro garçom: o mesmo pedido passa para quem está na frente.
    update public.pedidos_carimbo p
       set tag_id = p_tag,
           tags_tentadas = case when p_tag = any (p.tags_tentadas) then p.tags_tentadas else p.tags_tentadas || p_tag end
     where p.id = v_pendente;
    return query select v_pendente, 'pendente'; return;
  end if;

  insert into public.pedidos_carimbo (id, estabelecimento_id, tag_id, tags_tentadas, cliente_id, mesa_numero, origem, criado_em, expira_em)
  values (p_id, v_estab, p_tag, array[p_tag], p_cliente, p_mesa, p_origem, p_agora, p_agora + interval '5 minutes');
  return query select p_id, 'novo';
end;
$$;

-- Aprovar ou recusar. p_garcom nulo = dono.
create function public.decidir_pedido(
  p_id text, p_estab uuid, p_garcom uuid, p_aprovar boolean,
  p_agora timestamptz default now()
)
returns text language plpgsql set search_path = ''
as $$
declare
  v public.pedidos_carimbo;
  v_meta int;
  v_dia date;
begin
  select * into v from public.pedidos_carimbo p where p.id = p_id and p.estabelecimento_id = p_estab for update;
  if not found then return 'nao_encontrado'; end if;
  if p_garcom is not null and not exists (
    select 1 from public.tags t join public.garcons g on g.id = t.garcom_id
     where t.id = v.tag_id and g.id = p_garcom and g.ativo
  ) then
    return 'nao_encontrado';
  end if;
  if v.status <> 'pendente' then return 'ja_decidido'; end if;
  if v.expira_em <= p_agora then
    update public.pedidos_carimbo set status = 'expirado' where id = p_id;
    return 'expirado';
  end if;

  if p_aprovar then
    select e.meta_fidelidade, (p_agora at time zone e.fuso)::date into v_meta, v_dia
      from public.estabelecimentos e where e.id = p_estab;
    perform 1 from public.clientes c where c.id = v.cliente_id for update;
    if exists (select 1 from public.carimbos k where k.cliente_id = v.cliente_id and k.dia = v_dia)
       or public.carimbos_no_cartao(v.cliente_id) >= v_meta then
      update public.pedidos_carimbo
         set status = 'recusado', decidido_em = p_agora, decidido_por = coalesce(p_garcom::text, 'dono')
       where id = p_id;
      return 'ja_carimbado';
    end if;
    insert into public.carimbos (cliente_id, estabelecimento_id, dia, criado_em, pedido_id, tag_id, aprovado_por, origem)
    values (v.cliente_id, p_estab, v_dia, p_agora, p_id, v.tag_id, coalesce(p_garcom::text, 'dono'), v.origem);
    perform public.codigo_do_premio(v.cliente_id);
  end if;

  update public.pedidos_carimbo
     set status = case when p_aprovar then 'aprovado' else 'recusado' end,
         decidido_em = p_agora, decidido_por = coalesce(p_garcom::text, 'dono')
   where id = p_id;
  return case when p_aprovar then 'aprovado' else 'recusado' end;
end;
$$;

create function public.resgatar_premio(
  p_estab uuid, p_cliente uuid, p_por text, p_agora timestamptz default now()
)
returns boolean language plpgsql set search_path = ''
as $$
declare v_meta int;
begin
  select e.meta_fidelidade into v_meta
    from public.clientes c join public.estabelecimentos e on e.id = c.estabelecimento_id
   where c.id = p_cliente and c.estabelecimento_id = p_estab for update of c;
  if not found or public.carimbos_no_cartao(p_cliente) < v_meta then
    return false;
  end if;
  insert into public.resgates (cliente_id, estabelecimento_id, criado_em, resgatado_por)
  values (p_cliente, p_estab, p_agora, p_por);
  update public.clientes set codigo_premio = null where id = p_cliente;
  return true;
end;
$$;

create function public.consumir_limite(p_chave text, p_maximo int, p_segundos int)
returns boolean language plpgsql set search_path = ''
as $$
declare v_total int;
begin
  insert into public.limites as l (chave, inicio, total) values (p_chave, now(), 1)
  on conflict (chave) do update set
    total  = case when l.inicio < now() - make_interval(secs => p_segundos) then 1 else l.total + 1 end,
    inicio = case when l.inicio < now() - make_interval(secs => p_segundos) then now() else l.inicio end
  returning l.total into v_total;
  return v_total <= p_maximo;
end;
$$;

-- Conta a tentativa antes de conferir o PIN. A cada 5 erros, 15 minutos de bloqueio;
-- com 15 seguidos, só o dono libera (definindo um PIN novo).
create function public.tentar_pin(p_garcom uuid)
returns boolean language plpgsql set search_path = ''
as $$
declare v public.garcons;
begin
  select * into v from public.garcons g where g.id = p_garcom and g.ativo for update;
  if not found or v.erros_pin >= 15 or v.bloqueado_ate > now() then return false; end if;
  update public.garcons set
    erros_pin = v.erros_pin + 1,
    bloqueado_ate = case when (v.erros_pin + 1) % 5 = 0 then now() + interval '15 minutes' end
  where id = p_garcom;
  return true;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'carimbos_no_cartao(uuid)', 'codigo_do_premio(uuid)', 'expirar_pedidos(uuid, timestamptz)',
    'criar_pedido(text, uuid, uuid, int, text, timestamptz)',
    'decidir_pedido(text, uuid, uuid, boolean, timestamptz)',
    'resgatar_premio(uuid, uuid, text, timestamptz)',
    'consumir_limite(text, int, int)', 'tentar_pin(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Mudou a meta: refaz os códigos de prêmio, para a busca do painel não ficar para trás.
create function public.recontar_premios()
returns trigger language plpgsql set search_path = ''
as $$
begin
  update public.clientes c set codigo_premio = null
   where c.estabelecimento_id = new.id and c.codigo_premio is not null
     and public.carimbos_no_cartao(c.id) < new.meta_fidelidade;
  perform public.codigo_do_premio(c.id) from public.clientes c
    where c.estabelecimento_id = new.id and public.carimbos_no_cartao(c.id) >= new.meta_fidelidade;
  return null;
end;
$$;
revoke execute on function public.recontar_premios() from public, anon, authenticated;

create trigger estabelecimentos_recontar_premios
  after update of meta_fidelidade on public.estabelecimentos
  for each row when (old.meta_fidelidade is distinct from new.meta_fidelidade)
  execute function public.recontar_premios();

-- Cartões que já estavam completos antes desta migração.
select public.codigo_do_premio(c.id)
  from public.clientes c join public.estabelecimentos e on e.id = c.estabelecimento_id
 where public.carimbos_no_cartao(c.id) >= e.meta_fidelidade;
