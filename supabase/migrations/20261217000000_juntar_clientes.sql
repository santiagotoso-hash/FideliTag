-- Juntar cadastros duplicados do mesmo cliente (feito pelo dono ou supervisor).
-- Tudo numa transação: aparelhos, toques, carimbos, resgates, pedidos e envios de promoção passam para o cadastro mantido.

-- Registro do que foi juntado, para conferir depois (não há como desfazer pelo painel).
create table public.juncoes_clientes (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  mantido_id          uuid not null,
  removidos           jsonb not null,
  feito_por           text,
  criado_em           timestamptz not null default now()
);
create index on public.juncoes_clientes (estabelecimento_id, criado_em desc);
alter table public.juncoes_clientes enable row level security;
revoke all on public.juncoes_clientes from anon, authenticated;
grant select, insert, update, delete on public.juncoes_clientes to service_role;

create function public.juntar_clientes(p_estab uuid, p_manter uuid, p_remover uuid[], p_por text)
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

    delete from public.clientes where id = r.id;
  end loop;

  insert into public.juncoes_clientes (estabelecimento_id, mantido_id, removidos, feito_por)
  values (p_estab, p_manter, v_removidos, p_por);

  -- Com os carimbos somados o cartão pode ter completado: gera o código do prêmio.
  perform public.codigo_do_premio(p_manter);
  return 'ok';
end;
$$;
revoke execute on function public.juntar_clientes(uuid, uuid, uuid[], text) from public, anon, authenticated;
grant execute on function public.juntar_clientes(uuid, uuid, uuid[], text) to service_role;
