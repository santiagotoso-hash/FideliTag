-- Avisos dentro do painel (hoje: "cliente completou a cartela"). Dono e supervisores veem; cada login tem o seu "visto".
create table public.avisos (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  tipo                text not null check (tipo in ('cartela_completa')),
  cliente_id          uuid references public.clientes on delete set null,
  cliente_nome        text not null,
  whatsapp            text,
  premio              text,
  ref                 text not null,
  criado_em           timestamptz not null default now(),
  unique (cliente_id, tipo, ref)
);
create index on public.avisos (estabelecimento_id, criado_em desc);
alter table public.avisos enable row level security;
revoke all on public.avisos from anon, authenticated;
grant select, insert, update, delete on public.avisos to service_role;
grant select on public.avisos to authenticated;
create policy dono_le on public.avisos
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));

-- Até quando cada login já viu os avisos (o que vier depois conta como novo).
create table public.avisos_visto (
  user_id   uuid primary key references auth.users on delete cascade,
  visto_em  timestamptz not null default now()
);
alter table public.avisos_visto enable row level security;
revoke all on public.avisos_visto from anon, authenticated;
grant select, insert, update, delete on public.avisos_visto to service_role;
