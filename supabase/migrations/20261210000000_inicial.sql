-- Tabelas do briefing (PROJETO.md), mais "aparelhos" (lembrar o cliente no celular).

create table public.estabelecimentos (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nome             text not null,
  slogan           text not null default '',
  instagram        text,
  whatsapp         text,
  link_avaliacao   text,
  meta_fidelidade  int  not null default 10 check (meta_fidelidade between 1 and 50),
  premio           text not null default '',
  cardapio         jsonb not null default '[]'::jsonb check (jsonb_typeof(cardapio) = 'array'),
  ativo            boolean not null default true,
  criado_em        timestamptz not null default now()
);

create table public.tags (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  tipo                text not null check (tipo in ('mesa', 'balcao')),
  mesa_numero         int check (mesa_numero > 0),
  uid                 text check (uid ~ '^[0-9A-F]{14}$'),
  ultimo_contador     int,
  codigo_curto        text not null unique check (codigo_curto ~ '^[A-Za-z0-9]{4,16}$'),
  check ((tipo = 'mesa') = (mesa_numero is not null))
);
create index on public.tags (estabelecimento_id);

create table public.clientes (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  nome                text not null check (char_length(nome) between 2 and 80),
  whatsapp            text not null check (whatsapp ~ '^55[1-9][0-9]{9,10}$'),
  aniversario_dia     int check (aniversario_dia between 1 and 31),
  aniversario_mes     int check (aniversario_mes between 1 and 12),
  aceita_promocoes    boolean not null default false,
  consentimento_em    timestamptz,
  criado_em           timestamptz not null default now(),
  unique (estabelecimento_id, whatsapp),
  unique (id, estabelecimento_id),
  check ((aniversario_dia is null) = (aniversario_mes is null)),
  check (not aceita_promocoes or consentimento_em is not null)
);

-- Só o hash do token do cookie é guardado.
create table public.aparelhos (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.clientes on delete cascade,
  token_hash  text not null unique,
  criado_em   timestamptz not null default now()
);
create index on public.aparelhos (cliente_id);

-- Todo toque é registrado; "valido" diz se serve para carimbo.
create table public.toques (
  id          uuid primary key default gen_random_uuid(),
  tag_id      uuid not null references public.tags on delete cascade,
  cliente_id  uuid references public.clientes on delete set null,
  contador    int,
  valido      boolean not null,
  motivo      text check (motivo in ('sem_parametros', 'tag_sem_uid', 'uid_diferente', 'contador_repetido')),
  criado_em   timestamptz not null default now(),
  user_agent  text,
  check (valido = (motivo is null))
);
create index on public.toques (tag_id, criado_em desc);
create index on public.toques (cliente_id);

create table public.carimbos (
  id                  uuid primary key default gen_random_uuid(),
  cliente_id          uuid not null,
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  toque_id            uuid not null unique references public.toques on delete cascade,
  criado_em           timestamptz not null default now(),
  foreign key (cliente_id, estabelecimento_id)
    references public.clientes (id, estabelecimento_id) on delete cascade
);
-- Máximo 1 carimbo por cliente por dia (dia no horário de Brasília).
create unique index carimbos_um_por_dia
  on public.carimbos (cliente_id, ((criado_em at time zone 'America/Sao_Paulo')::date));

create table public.resgates (
  id                  uuid primary key default gen_random_uuid(),
  cliente_id          uuid not null,
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  criado_em           timestamptz not null default now(),
  foreign key (cliente_id, estabelecimento_id)
    references public.clientes (id, estabelecimento_id) on delete cascade
);
create index on public.resgates (cliente_id, criado_em desc);

-- RLS ligado e sem políticas: a chave pública não lê nem grava nada.
-- Só o servidor Next.js (chave secreta / service_role) acessa. As políticas do
-- dono do bar entram junto com o painel.
alter table public.estabelecimentos enable row level security;
alter table public.tags             enable row level security;
alter table public.clientes         enable row level security;
alter table public.aparelhos        enable row level security;
alter table public.toques           enable row level security;
alter table public.carimbos         enable row level security;
alter table public.resgates         enable row level security;

grant select, insert, update, delete on
  public.estabelecimentos, public.tags, public.clientes, public.aparelhos,
  public.toques, public.carimbos, public.resgates
to service_role;

-- Registra o toque e valida UID + contador numa única transação.
-- Não retorna linha se o código não existe ou o estabelecimento está inativo.
create function public.registrar_toque(
  p_codigo      text,
  p_uid         text,
  p_contador    int,
  p_token_hash  text,
  p_user_agent  text
)
returns table (toque_id uuid, slug text, tipo text, mesa_numero int, valido boolean, motivo text)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_tag      public.tags;
  v_slug     text;
  v_cliente  uuid;
  v_motivo   text;
  v_toque    uuid;
begin
  select t.* into v_tag
    from public.tags t
    join public.estabelecimentos e on e.id = t.estabelecimento_id
   where t.codigo_curto = p_codigo and e.ativo;
  if not found then
    return;
  end if;

  select e.slug into v_slug from public.estabelecimentos e where e.id = v_tag.estabelecimento_id;

  select c.id into v_cliente
    from public.aparelhos a
    join public.clientes c on c.id = a.cliente_id
   where a.token_hash = p_token_hash and c.estabelecimento_id = v_tag.estabelecimento_id;

  if p_uid is null or p_contador is null then
    v_motivo := 'sem_parametros';
  elsif v_tag.uid is null then
    v_motivo := 'tag_sem_uid';
  elsif v_tag.uid <> upper(p_uid) then
    v_motivo := 'uid_diferente';
  else
    -- O UPDATE condicional impede que o mesmo contador valha duas vezes,
    -- mesmo com duas requisições simultâneas.
    update public.tags t set ultimo_contador = p_contador
     where t.id = v_tag.id
       and (t.ultimo_contador is null or t.ultimo_contador < p_contador);
    if not found then
      v_motivo := 'contador_repetido';
    end if;
  end if;

  insert into public.toques (tag_id, cliente_id, contador, valido, motivo, user_agent)
  values (v_tag.id, v_cliente, p_contador, v_motivo is null, v_motivo, left(p_user_agent, 400))
  returning id into v_toque;

  return query select v_toque, v_slug, v_tag.tipo, v_tag.mesa_numero, v_motivo is null, v_motivo;
end;
$$;

-- Cria o cliente ou reconhece pelo WhatsApp (troca de aparelho) e liga o aparelho.
-- Cliente já existente: nome e aniversário não são sobrescritos; o consentimento
-- pode ser concedido, mas nunca é retirado só porque a caixa veio desmarcada.
create function public.cadastrar_cliente(
  p_estabelecimento_id  uuid,
  p_nome                text,
  p_whatsapp            text,
  p_dia                 int,
  p_mes                 int,
  p_aceita              boolean,
  p_token_hash          text,
  p_toque_id            uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_cliente uuid;
begin
  insert into public.clientes as c (
    estabelecimento_id, nome, whatsapp, aniversario_dia, aniversario_mes,
    aceita_promocoes, consentimento_em
  )
  values (
    p_estabelecimento_id, p_nome, p_whatsapp, p_dia, p_mes,
    p_aceita, case when p_aceita then now() end
  )
  on conflict (estabelecimento_id, whatsapp) do update set
    aniversario_dia  = coalesce(c.aniversario_dia, excluded.aniversario_dia),
    aniversario_mes  = coalesce(c.aniversario_mes, excluded.aniversario_mes),
    aceita_promocoes = c.aceita_promocoes or excluded.aceita_promocoes,
    consentimento_em = case when c.aceita_promocoes then c.consentimento_em
                            else excluded.consentimento_em end
  returning c.id into v_cliente;

  insert into public.aparelhos (cliente_id, token_hash) values (v_cliente, p_token_hash);

  -- Atribui ao cliente o toque que o trouxe até o cadastro.
  update public.toques q set cliente_id = v_cliente
   where q.id = p_toque_id
     and q.cliente_id is null
     and exists (select 1 from public.tags t
                  where t.id = q.tag_id and t.estabelecimento_id = p_estabelecimento_id);

  return v_cliente;
end;
$$;

revoke execute on function public.registrar_toque(text, text, int, text, text) from public, anon, authenticated;
revoke execute on function public.cadastrar_cliente(uuid, text, text, int, int, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.registrar_toque(text, text, int, text, text) to service_role;
grant execute on function public.cadastrar_cliente(uuid, text, text, int, int, boolean, text, uuid) to service_role;
