-- Envio de mensagens por API de WhatsApp. Cada restaurante contrata o serviço (Z-API ou API oficial da Meta)
-- e entrega a chave. As credenciais ficam CIFRADAS (a chave de cifragem está só no servidor) e nunca voltam para a tela.

create table public.whatsapp_config (
  estabelecimento_id  uuid primary key references public.estabelecimentos on delete cascade,
  provedor            text not null check (provedor in ('zapi', 'meta')),
  credenciais         text not null,
  ativo               boolean not null default false,
  envia_promocoes     boolean not null default true,
  envia_aniversario   boolean not null default false,
  envia_premio        boolean not null default false,
  msg_aniversario     text check (char_length(msg_aniversario) <= 1000),
  msg_premio          text check (char_length(msg_premio) <= 1000),
  atualizado_em       timestamptz not null default now()
);
alter table public.whatsapp_config enable row level security;
revoke all on public.whatsapp_config from anon, authenticated;
grant select, insert, update, delete on public.whatsapp_config to service_role;

-- Um registro por mensagem: impede enviar duas vezes a mesma coisa (mesma promoção, mesmo aniversário do ano, mesma cartela).
create table public.whatsapp_envios (
  id                  uuid primary key default gen_random_uuid(),
  estabelecimento_id  uuid not null references public.estabelecimentos on delete cascade,
  cliente_id          uuid not null references public.clientes on delete cascade,
  tipo                text not null check (tipo in ('promocao', 'aniversario', 'premio', 'teste')),
  ref                 text not null,
  status              text not null check (status in ('enviando', 'enviado', 'erro')),
  erro                text,
  criado_em           timestamptz not null default now(),
  unique (cliente_id, tipo, ref)
);
create index on public.whatsapp_envios (estabelecimento_id, criado_em desc);
alter table public.whatsapp_envios enable row level security;
revoke all on public.whatsapp_envios from anon, authenticated;
grant select, insert, update, delete on public.whatsapp_envios to service_role;
