-- Datas das visitas de cada cliente: dias com toque reconhecido e dias em que sentou vindo da fila.

-- O dono passa a ler da fila só o necessário para saber quando o cliente sentou (sem nome nem o token do link).
grant select (cliente_id, estabelecimento_id, status, encerrado_em) on public.fila_entradas to authenticated;
create policy dono_le on public.fila_entradas
  for select to authenticated using (estabelecimento_id = (select public.meu_estabelecimento()));

-- Visita = dia (horário de Brasília). Toque e fila no mesmo dia contam uma vez só.
create or replace view public.painel_clientes with (security_invoker = true) as
select c.id, c.estabelecimento_id, c.nome, c.whatsapp, c.aniversario_dia, c.aniversario_mes,
       c.aceita_promocoes, c.consentimento_em, c.criado_em,
       v.visitas, v.ultima_visita,
       (select count(*) from public.carimbos k where k.cliente_id = c.id) as carimbos_total,
       v.datas_visitas
  from public.clientes c
  cross join lateral (
    select count(distinct (q.quando at time zone 'America/Sao_Paulo')::date) as visitas,
           max(q.quando) as ultima_visita,
           -- da mais recente para a mais antiga
           coalesce(array_agg(distinct (q.quando at time zone 'America/Sao_Paulo')::date
                              order by (q.quando at time zone 'America/Sao_Paulo')::date desc)
                    filter (where q.quando is not null), '{}') as datas_visitas
      from (
        select t.criado_em as quando
          from public.toques t
         where t.cliente_id = c.id and (t.motivo is null or t.motivo = 'sem_parametros')
        union all
        select f.encerrado_em
          from public.fila_entradas f
         where f.cliente_id = c.id and f.status = 'sentado'
      ) q
  ) v;
