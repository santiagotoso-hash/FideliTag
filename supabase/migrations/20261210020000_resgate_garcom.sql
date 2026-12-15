-- Resgate pela tag do garçom: com o cartão cheio, o toque registra o resgate e zera o cartão.

alter table public.resgates add column toque_id uuid unique references public.toques on delete cascade;

create or replace function public.carimbar_toque()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_estabelecimento uuid;
  v_meta            int;
  v_ultimo_resgate  timestamptz;
begin
  if not new.valido or new.cliente_id is null or new.criado_em < now() - interval '15 minutes' then
    return null;
  end if;

  select e.id, e.meta_fidelidade into v_estabelecimento, v_meta
    from public.tags t
    join public.estabelecimentos e on e.id = t.estabelecimento_id
   where t.id = new.tag_id and t.tipo = 'garcom';
  if not found then
    return null;
  end if;

  -- Trava o cliente para dois toques simultâneos não passarem da meta.
  perform 1 from public.clientes c where c.id = new.cliente_id for update;

  select max(r.criado_em) into v_ultimo_resgate
    from public.resgates r where r.cliente_id = new.cliente_id;

  if (select count(*) from public.carimbos k
       where k.cliente_id = new.cliente_id
         and (v_ultimo_resgate is null or k.criado_em > v_ultimo_resgate)) >= v_meta then
    -- Só resgata no toque de quem já era reconhecido (INSERT). Quem termina o
    -- cadastro depois do toque (UPDATE) ainda não viu a tela do prêmio.
    if tg_op = 'INSERT' then
      insert into public.resgates (cliente_id, estabelecimento_id, toque_id)
      values (new.cliente_id, v_estabelecimento, new.id);
    end if;
    return null;
  end if;

  -- O índice carimbos_um_por_dia descarta o segundo carimbo do dia.
  insert into public.carimbos (cliente_id, estabelecimento_id, toque_id)
  values (new.cliente_id, v_estabelecimento, new.id)
  on conflict do nothing;
  return null;
end;
$$;
