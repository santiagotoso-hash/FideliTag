-- Painel de superadmin da LitoCode: cria restaurantes e os acessos dos donos/supervisores.
-- Só o servidor Next.js (service_role) lê e grava: nenhum login comum enxerga estas tabelas.

create table public.superadmins (
  user_id    uuid primary key references auth.users on delete cascade,
  criado_em  timestamptz not null default now()
);
alter table public.superadmins enable row level security;
revoke all on public.superadmins from anon, authenticated;
grant select, insert, update, delete on public.superadmins to service_role;

-- Uma linha por restaurante, para a lista do admin (uma consulta só).
create function public.admin_resumo()
returns table (
  id uuid, slug text, nome text, ativo boolean, criado_em timestamptz,
  clientes bigint, carimbos_30d bigint, acessos bigint, ultimo_toque timestamptz
)
language sql stable set search_path = ''
as $$
  select e.id, e.slug, e.nome, e.ativo, e.criado_em,
         (select count(*) from public.clientes c where c.estabelecimento_id = e.id),
         (select count(*) from public.carimbos k
           where k.estabelecimento_id = e.id and k.criado_em >= now() - interval '30 days'),
         (select count(*) from public.donos d where d.estabelecimento_id = e.id),
         (select max(t.criado_em) from public.toques t
            join public.tags g on g.id = t.tag_id
           where g.estabelecimento_id = e.id)
    from public.estabelecimentos e
   order by e.nome
$$;
revoke execute on function public.admin_resumo() from public, anon, authenticated;
grant execute on function public.admin_resumo() to service_role;
