-- Promoção com imagem e o registro de para quem o WhatsApp já foi aberto.
create table public.promocoes (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  imagem_path         text not null,
  mensagem            text not null check (char_length(mensagem) between 1 and 500),
  criado_em           timestamptz not null default now()
);
create index on public.promocoes (estabelecimento_id, criado_em desc);

create table public.promocao_envios (
  promocao_id  uuid not null references public.promocoes on delete cascade,
  cliente_id   uuid not null references public.clientes on delete cascade,
  aberto_em    timestamptz not null default now(),
  primary key (promocao_id, cliente_id)
);

alter table public.promocoes       enable row level security;
alter table public.promocao_envios enable row level security;
revoke all on public.promocoes, public.promocao_envios from anon, authenticated;
grant select on public.promocoes, public.promocao_envios to authenticated;
grant select, insert, update, delete on public.promocoes, public.promocao_envios to service_role;

create policy dono_le on public.promocoes
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));
create policy dono_le on public.promocao_envios
  for select to authenticated using (
    promocao_id in (select id from public.promocoes where estabelecimento_id = (select public.meu_estabelecimento()))
  );
