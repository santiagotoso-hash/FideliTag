-- Painel do dono do bar: cada login enxerga só o próprio estabelecimento.
-- O dono só LÊ pelo banco; gravações passam pelo servidor Next.js, que valida.

create table public.donos (
  user_id             uuid primary key references auth.users on delete cascade,
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  criado_em           timestamptz not null default now()
);
alter table public.donos enable row level security;
grant select, insert, update, delete on public.donos to service_role;

-- Zera o que a chave pública tenha recebido por padrão e libera só leitura.
revoke all on
  public.estabelecimentos, public.tags, public.clientes, public.aparelhos,
  public.toques, public.carimbos, public.resgates, public.donos
from anon, authenticated;

grant select on public.donos, public.estabelecimentos, public.clientes, public.carimbos, public.resgates
  to authenticated;
-- Sem UID/contador das tags e sem user_agent dos toques.
grant select (id, estabelecimento_id, tipo, mesa_numero, codigo_curto) on public.tags to authenticated;
grant select (id, tag_id, cliente_id, valido, motivo, criado_em) on public.toques to authenticated;

create policy dono_le_o_proprio_vinculo on public.donos
  for select to authenticated using (user_id = (select auth.uid()));

create function public.meu_estabelecimento()
returns uuid language sql stable set search_path = ''
as $$ select estabelecimento_id from public.donos where user_id = (select auth.uid()) $$;
revoke execute on function public.meu_estabelecimento() from public, anon;
grant execute on function public.meu_estabelecimento() to authenticated;

create policy dono_le on public.estabelecimentos
  for select to authenticated using (id = (select public.meu_estabelecimento()));
create policy dono_le on public.tags
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));
create policy dono_le on public.clientes
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));
create policy dono_le on public.carimbos
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));
create policy dono_le on public.resgates
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));
create policy dono_le on public.toques
  for select to authenticated using (
    tag_id in (select id from public.tags where estabelecimento_id = (select public.meu_estabelecimento()))
  );

-- Visita = dia (horário de Brasília) com toque reconhecido; link reaberto não conta.
create view public.painel_clientes with (security_invoker = true) as
select c.id, c.estabelecimento_id, c.nome, c.whatsapp, c.aniversario_dia, c.aniversario_mes,
       c.aceita_promocoes, c.consentimento_em, c.criado_em,
       v.visitas, v.ultima_visita,
       (select count(*) from public.carimbos k where k.cliente_id = c.id) as carimbos_total
  from public.clientes c
  cross join lateral (
    select count(distinct (t.criado_em at time zone 'America/Sao_Paulo')::date) as visitas,
           max(t.criado_em) as ultima_visita
      from public.toques t
     where t.cliente_id = c.id and (t.motivo is null or t.motivo = 'sem_parametros')
  ) v;
revoke all on public.painel_clientes from anon, authenticated;
grant select on public.painel_clientes to authenticated;

-- Toques de mesa e balcão, agrupados por local e hora (a tag do garçom fica de fora).
create function public.painel_toques(p_dias int)
returns table (tipo text, mesa_numero int, hora int, total bigint)
language sql stable set search_path = ''
as $$
  select g.tipo, g.mesa_numero,
         extract(hour from t.criado_em at time zone 'America/Sao_Paulo')::int, count(*)
    from public.toques t
    join public.tags g on g.id = t.tag_id
   where g.tipo <> 'garcom'
     and (t.motivo is null or t.motivo = 'sem_parametros')
     and t.criado_em >= now() - make_interval(days => p_dias)
   group by 1, 2, 3
$$;
revoke execute on function public.painel_toques(int) from public, anon;
grant execute on function public.painel_toques(int) to authenticated;
