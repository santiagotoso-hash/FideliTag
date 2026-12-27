import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import EntradaFila from "@/components/fila/EntradaFila";
import { buscarEstabelecimento } from "@/lib/dados";
import { configFila, cookieFila, estadoDaFila, gruposEsperando } from "@/lib/fila-servidor";
import { urlImagem } from "@/lib/imagem";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "Fila de espera" };

export default async function Entrada({ params }: Props) {
  const { slug } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar) notFound();
  const config = await configFila(bar.id);
  if (!config) notFound();

  // Este aparelho já está na fila: volta para a própria página.
  const token = (await cookies()).get(cookieFila(slug))?.value;
  const estado = token ? await estadoDaFila(token) : null;
  if (estado && (estado.status === "aguardando" || estado.status === "chamado")) redirect(`/e/${slug}/fila/${token}`);

  return (
    <EntradaFila
      slug={slug}
      nome={bar.nome}
      logo={urlImagem(bar.logo_path)}
      foto={urlImagem(bar.foto_path)}
      esperando={await gruposEsperando(bar.id)}
      aberta={config.aberta}
      exigirCodigo={config.exigir_codigo}
      maxPessoas={config.max_pessoas}
    />
  );
}
