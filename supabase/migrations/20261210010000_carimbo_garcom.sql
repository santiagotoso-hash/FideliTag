-- O carimbo vem da tag do garçom, apresentada ao cliente depois da conta paga.

alter table public.tags drop constraint tags_tipo_check;
alter table public.tags add constraint tags_tipo_check check (tipo in ('mesa', 'balcao', 'garcom'));

-- Carimba quando um toque válido na tag do garçom fica ligado a um cliente:
-- na hora do toque (cliente já cadastrado) ou ao terminar o cadastro, em até 15 min.
create function public.carimbar_toque()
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
    return null;
  end if;

  -- O índice carimbos_um_por_dia descarta o segundo carimbo do dia.
  insert into public.carimbos (cliente_id, estabelecimento_id, toque_id)
  values (new.cliente_id, v_estabelecimento, new.id)
  on conflict do nothing;
  return null;
end;
$$;

create trigger toques_carimbar
  after insert or update of cliente_id on public.toques
  for each row execute function public.carimbar_toque();
