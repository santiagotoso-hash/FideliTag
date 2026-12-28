-- Restaurante que já tem cardápio online: o botão "Cardápio" abre esse link no lugar do cardápio do sistema.
alter table public.estabelecimentos
  add column link_cardapio text check (link_cardapio is null or (link_cardapio like 'https://%' and char_length(link_cardapio) <= 500));
