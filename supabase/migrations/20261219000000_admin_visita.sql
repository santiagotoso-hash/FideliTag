-- Superadmin entra no painel de um restaurante para ajudar na configuração, com as mesmas permissões do dono.
-- A "visita" fica registrada aqui (só o servidor escreve) e vale só para quem está em superadmins.
create table public.admin_visitas (
  user_id             uuid primary key references auth.users on delete cascade,
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  criado_em           timestamptz not null default now()
);
alter table public.admin_visitas enable row level security;
revoke all on public.admin_visitas from anon, authenticated;
grant select, insert, update, delete on public.admin_visitas to service_role;

-- Todas as políticas do painel usam meu_estabelecimento(): assim o RLS passa a valer para a visita do superadmin
-- do mesmo jeito que vale para o dono (ele só enxerga aquele restaurante). Precisa ser security definer para
-- ler admin_visitas, que o login comum não pode consultar.
create or replace function public.meu_estabelecimento()
returns uuid language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select v.estabelecimento_id
       from public.admin_visitas v
       join public.superadmins s on s.user_id = v.user_id
      where v.user_id = (select auth.uid())),
    (select d.estabelecimento_id from public.donos d where d.user_id = (select auth.uid()))
  )
$$;
revoke execute on function public.meu_estabelecimento() from public, anon;
grant execute on function public.meu_estabelecimento() to authenticated;
