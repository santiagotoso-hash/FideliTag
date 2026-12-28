-- O cliente corrige a quantidade de pessoas do próprio grupo, sem perder o lugar. Depois de chamado não muda mais:
-- a mesa já foi escolhida para aquele tamanho.
create function public.fila_pessoas(p_token text, p_pessoas int)
returns text language plpgsql set search_path = ''
as $$
declare
  f public.fila_config;
  v public.fila_entradas;
  v_estab uuid;
begin
  select q.estabelecimento_id into v_estab from public.fila_entradas q where q.token = p_token;
  if not found then return 'nao_encontrado'; end if;
  select * into f from public.fila_travar(v_estab);
  if not found then return 'desligado'; end if;
  select * into v from public.fila_entradas q where q.token = p_token for update;
  if v.status not in ('pendente', 'aguardando') then return 'mudou'; end if;
  if p_pessoas is null or p_pessoas not between 1 and f.max_pessoas then return 'invalido'; end if;
  update public.fila_entradas set pessoas = p_pessoas where id = v.id;
  return 'ok';
end;
$$;

revoke execute on function public.fila_pessoas(text, int) from public, anon, authenticated;
grant execute on function public.fila_pessoas(text, int) to service_role;
