import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QrCodes from "@/components/QrCodes";
import { garcomLogado } from "@/lib/ator";
import { buscarEstabelecimento } from "@/lib/dados";
import { itensDeQr } from "@/lib/qr";
import { db } from "@/lib/supabase";
import { sairGarcom } from "../../actions";
import "../../../painel/painel.css";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "QR codes" };

export default async function QrCodesDoGarcom({ params }: Props) {
  const { slug } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar) notFound();
  // Só garçom com PIN válido neste restaurante; sem login volta para a entrada.
  const garcom = await garcomLogado(slug);
  if (!garcom) redirect(`/garcom/${slug}`);

  // Só o código curto: UID e contador das tags nunca saem do servidor.
  const { data, error } = await db()
    .from("tags")
    .select("tipo, mesa_numero, codigo_curto")
    .eq("estabelecimento_id", garcom.estabelecimentoId)
    .in("tipo", ["mesa", "balcao"]);
  if (error) throw error;

  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const origem = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}`;

  return (
    <div className="painel">
      <header className="barra">
        <h1>{garcom.nome}</h1>
        <Link href={`/garcom/${slug}`}>Pedidos</Link>
        <form action={sairGarcom}>
          <input type="hidden" name="slug" value={slug} />
          <button>Sair</button>
        </form>
      </header>
      <QrCodes itens={itensDeQr(origem, slug, bar.nome, data)} arquivo={`qr-${slug}`} />
    </div>
  );
}
