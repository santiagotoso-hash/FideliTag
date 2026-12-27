import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PainelFila from "@/components/fila/PainelFila";
import { garcomLogado } from "@/lib/ator";
import { buscarEstabelecimento } from "@/lib/dados";
import { configFila } from "@/lib/fila-servidor";
import "../../../painel/painel.css";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "Fila de espera" };

export default async function FilaDoGarcom({ params }: Props) {
  const { slug } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar || !(await configFila(bar.id))) notFound();
  const garcom = await garcomLogado(slug);
  if (!garcom) redirect(`/garcom/${slug}`);

  return (
    <div className="painel">
      <header className="barra">
        <div className="topo">
          <h1>Fila · {garcom.nome}</h1>
          <Link href={`/garcom/${slug}`}>Carimbos</Link>
        </div>
      </header>
      <PainelFila slug={slug} como="garcom" />
    </div>
  );
}
