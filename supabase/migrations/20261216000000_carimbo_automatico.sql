-- Carimbo automático (opcional, por restaurante): ao encostar no chaveiro, o carimbo nasce na hora, sem aprovação.
-- Continua valendo: 1 por dia, horário de funcionamento, meta, limites de uso. Quem digita o código
-- (origem 'pin', sem NFC) segue precisando de aprovação, porque o código é curto e fácil de adivinhar.

alter table public.estabelecimentos add column carimbo_automatico boolean not null default false;

create or replace function public.criar_pedido(
  p_id text, p_tag uuid, p_cliente uuid, p_mesa int, p_origem text,
  p_agora timestamptz default now()
)
returns table (pedido_id text, situacao text)
language plpgsql set search_path = ''
as $$
#variable_conflict use_column
declare
  v_estab uuid;
  v_meta int;
  v_fuso text;
  v_auto boolean;
  v_pendente text;
  v_dia date;
begin
  select t.estabelecimento_id, e.meta_fidelidade, e.fuso, e.carimbo_automatico into v_estab, v_meta, v_fuso, v_auto
    from public.tags t
    join public.estabelecimentos e on e.id = t.estabelecimento_id
    join public.clientes c on c.id = p_cliente and c.estabelecimento_id = t.estabelecimento_id
   where t.id = p_tag and t.tipo = 'carimbo' and t.ativo and e.ativo
     and (t.garcom_id is null or exists (select 1 from public.garcons g where g.id = t.garcom_id and g.ativo));
  if not found then
    return query select null::text, 'desativado'; return;
  end if;

  perform 1 from public.clientes c where c.id = p_cliente for update;
  perform public.expirar_pedidos(v_estab, p_agora);

  if public.carimbos_no_cartao(p_cliente) >= v_meta then
    return query select null::text, 'completo'; return;
  end if;
  v_dia := (p_agora at time zone v_fuso)::date;
  if exists (select 1 from public.carimbos k where k.cliente_id = p_cliente and k.dia = v_dia) then
    return query select null::text, 'hoje'; return;
  end if;

  v_auto := v_auto and p_origem = 'chaveiro';

  select p.id into v_pendente from public.pedidos_carimbo p where p.cliente_id = p_cliente and p.status = 'pendente';
  if found then
    -- Encostou no chaveiro de outro garçom: o mesmo pedido passa para quem está na frente.
    update public.pedidos_carimbo p
       set tag_id = p_tag,
           tags_tentadas = case when p_tag = any (p.tags_tentadas) then p.tags_tentadas else p.tags_tentadas || p_tag end
     where p.id = v_pendente;
    if not v_auto then
      return query select v_pendente, 'pendente'; return;
    end if;
    -- Pedido antigo (feito pelo código) e agora o cliente encostou no chaveiro: vale como automático.
    update public.pedidos_carimbo
       set status = 'aprovado', origem = 'chaveiro', decidido_em = p_agora, decidido_por = 'automatico'
     where id = v_pendente;
    insert into public.carimbos (cliente_id, estabelecimento_id, dia, criado_em, pedido_id, tag_id, aprovado_por, origem)
    values (p_cliente, v_estab, v_dia, p_agora, v_pendente, p_tag, 'automatico', 'chaveiro');
    perform public.codigo_do_premio(p_cliente);
    return query select v_pendente, 'novo'; return;
  end if;

  if v_auto then
    insert into public.pedidos_carimbo
      (id, estabelecimento_id, tag_id, tags_tentadas, cliente_id, mesa_numero, origem, status, criado_em, expira_em, decidido_em, decidido_por)
    values (p_id, v_estab, p_tag, array[p_tag], p_cliente, p_mesa, p_origem, 'aprovado', p_agora, p_agora, p_agora, 'automatico');
    insert into public.carimbos (cliente_id, estabelecimento_id, dia, criado_em, pedido_id, tag_id, aprovado_por, origem)
    values (p_cliente, v_estab, v_dia, p_agora, p_id, p_tag, 'automatico', p_origem);
    perform public.codigo_do_premio(p_cliente);
    return query select p_id, 'novo'; return;
  end if;

  insert into public.pedidos_carimbo (id, estabelecimento_id, tag_id, tags_tentadas, cliente_id, mesa_numero, origem, criado_em, expira_em)
  values (p_id, v_estab, p_tag, array[p_tag], p_cliente, p_mesa, p_origem, p_agora, p_agora + interval '5 minutes');
  return query select p_id, 'novo';
end;
$$;
