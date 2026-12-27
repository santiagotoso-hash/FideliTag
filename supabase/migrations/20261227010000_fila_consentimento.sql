-- Número que já está na fila: a recusa acontece antes de tocar no cadastro.
create or replace function public.fila_entrar(
  p_estab uuid, p_nome text, p_whatsapp text, p_pessoas int, p_token text, p_origem text,
  p_aceita boolean default false, p_codigo text default null, p_agora timestamptz default now()
)
returns table (situacao text, entrada_id uuid)
language plpgsql set search_path = ''
as $$
#variable_conflict use_column
declare
  f public.fila_config;
  v_cliente uuid;
  v_entrada uuid;
begin
  select * into f from public.fila_travar(p_estab);
  if not found then return query select 'desligado', null::uuid; return; end if;
  if not f.aberta then return query select 'fechada', null::uuid; return; end if;
  if p_nome is null or char_length(p_nome) not between 2 and 80
     or p_pessoas is null or p_pessoas not between 1 and f.max_pessoas
     or p_origem not in ('qr', 'manual')
     or (p_origem = 'qr' and p_whatsapp is null) then
    return query select 'invalido', null::uuid; return;
  end if;
  if p_origem = 'qr' and f.exigir_codigo and p_codigo is distinct from public.fila_codigo_do_dia(p_estab, p_agora) then
    return query select 'codigo', null::uuid; return;
  end if;

  -- Recusado não muda nada: nem o consentimento de quem já está na fila.
  if exists (select 1 from public.fila_entradas q join public.clientes c on c.id = q.cliente_id
              where q.estabelecimento_id = p_estab and c.whatsapp = p_whatsapp and q.status in ('aguardando', 'chamado')) then
    return query select 'ja_na_fila', null::uuid; return;
  end if;

  if p_whatsapp is not null then
    insert into public.clientes as c (estabelecimento_id, nome, whatsapp, aceita_promocoes, consentimento_em)
    values (p_estab, p_nome, p_whatsapp, p_aceita, case when p_aceita then p_agora end)
    on conflict (estabelecimento_id, whatsapp) do update set
      aceita_promocoes = c.aceita_promocoes or excluded.aceita_promocoes,
      consentimento_em = case when c.aceita_promocoes then c.consentimento_em else excluded.consentimento_em end
    returning c.id into v_cliente;

  end if;

  insert into public.fila_entradas (estabelecimento_id, cliente_id, nome, pessoas, token, origem, criado_em, ordem)
  values (p_estab, v_cliente, p_nome, p_pessoas, p_token, p_origem, p_agora,
          coalesce((select max(q.ordem) from public.fila_entradas q where q.estabelecimento_id = p_estab), 0) + 1)
  returning id into v_entrada;
  return query select 'ok', v_entrada;
end;
$$;
