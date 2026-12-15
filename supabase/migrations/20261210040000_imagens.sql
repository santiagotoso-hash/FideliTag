-- Logomarca e foto do estabelecimento.
alter table public.estabelecimentos
  add column logo_path text,
  add column foto_path text;

-- Leitura pública (a página do cliente mostra as imagens). Sem políticas de
-- escrita: só o servidor (chave secreta) envia ou apaga. SVG fica de fora.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imagens', 'imagens', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
