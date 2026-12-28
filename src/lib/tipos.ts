export type Categoria = { cat: string; itens: [nome: string, descricao: string, preco: number][] };

export type Estabelecimento = {
  id: string;
  slug: string;
  nome: string;
  slogan: string;
  instagram: string | null;
  whatsapp: string | null;
  link_avaliacao: string | null;
  link_cardapio: string | null;
  meta_fidelidade: number;
  premio: string;
  cardapio: Categoria[];
  logo_path: string | null;
  foto_path: string | null;
};

export type Cliente = { nome: string; carimbos: number; codigoPremio: string | null };

export type Local = { tipo: "mesa"; numero: number } | { tipo: "balcao" } | null;
