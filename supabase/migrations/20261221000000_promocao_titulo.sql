-- Cada promoção passa a ter título (as antigas ficam sem título).
alter table public.promocoes add column titulo text check (char_length(titulo) between 1 and 80);
