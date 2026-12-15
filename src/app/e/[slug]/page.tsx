import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Pagina from "@/components/Pagina";
import { buscarCliente, buscarEstabelecimento } from "@/lib/dados";
import { urlImagem } from "@/lib/imagem";
import { cookieCliente } from "@/lib/sessao";
import type { Local } from "@/lib/tipos";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mesa?: string; local?: string; c?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const estabelecimento = await buscarEstabelecimento((await params).slug);
  return { title: estabelecimento?.nome, description: estabelecimento?.slogan };
}

export default async function PaginaDoEstabelecimento({ params, searchParams }: Props) {
  const { slug } = await params;
  const estabelecimento = await buscarEstabelecimento(slug);
  if (!estabelecimento) notFound();

  const { mesa, local, c } = await searchParams;
  const onde: Local = /^\d{1,4}$/.test(mesa ?? "")
    ? { tipo: "mesa", numero: Number(mesa) }
    : local === "balcao"
      ? { tipo: "balcao" }
      : null;

  const token = (await cookies()).get(cookieCliente(slug))?.value;
  const cliente = await buscarCliente(estabelecimento.id, token);
  // Veio do chaveiro sem cadastro: o código acompanha o formulário.
  const chaveiro = /^[A-Z0-9]{2,8}$/.test(c ?? "") ? c! : null;

  const { id: _id, ...publico } = estabelecimento;
  return <Pagina estabelecimento={publico} cliente={cliente} local={onde} chaveiro={chaveiro} logo={urlImagem(estabelecimento.logo_path)} foto={urlImagem(estabelecimento.foto_path)} />;
}
