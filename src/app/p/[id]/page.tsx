import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { urlImagem } from "@/lib/imagem";
import { db } from "@/lib/supabase";

// Página pública da promoção: o WhatsApp usa a imagem dela na prévia do link.
const buscar = cache(async (id: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await db()
    .from("promocoes")
    .select("titulo, mensagem, imagem_path, estabelecimentos!inner(nome, slug, ativo)")
    .eq("id", id)
    .eq("estabelecimentos.ativo", true)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const bar = data.estabelecimentos as unknown as { nome: string; slug: string };
  return { titulo: (data.titulo as string | null) ?? null, mensagem: data.mensagem as string, imagem: urlImagem(data.imagem_path as string)!, bar };
});

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const promocao = await buscar((await params).id);
  if (!promocao) return {};
  return {
    title: promocao.titulo ?? promocao.bar.nome,
    description: promocao.mensagem,
    openGraph: { title: promocao.titulo ?? promocao.bar.nome, description: promocao.mensagem, images: [promocao.imagem] },
  };
}

export default async function PaginaDaPromocao({ params }: Props) {
  const promocao = await buscar((await params).id);
  if (!promocao) notFound();
  return (
    <main className="texto">
      <h1>{promocao.titulo ?? promocao.bar.nome}</h1>
      {promocao.titulo && <p className="suave">{promocao.bar.nome}</p>}
      <p>{promocao.mensagem}</p>
      <img src={promocao.imagem} alt="Promoção" style={{ width: "100%", borderRadius: 16 }} />
      <p>
        <a href={`/e/${promocao.bar.slug}`}>Ver o cardápio</a>
      </p>
    </main>
  );
}
