import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import ConfigFila from "@/components/fila/ConfigFila";
import QrCodes from "@/components/QrCodes";
import { exigirEstabelecimento } from "@/lib/auth";
import { configFila } from "@/lib/fila-servidor";
import { db } from "@/lib/supabase";

export const metadata = { title: "Configurações da fila" };

export default async function AjustesDaFila() {
  const { banco, estabelecimentoId } = await exigirEstabelecimento();
  const config = await configFila(estabelecimentoId);
  if (!config) notFound();
  const bar = await banco.from("estabelecimentos").select("slug, nome").single();
  if (bar.error) throw bar.error;

  let codigo: string | null = null;
  if (config.exigir_codigo) {
    const r = await db().rpc("fila_codigo_do_dia", { p_estab: estabelecimentoId });
    if (r.error) throw r.error;
    codigo = r.data as string;
  }
  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const link = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}/e/${bar.data.slug}/fila`;

  return (
    <>
      <h2>Configurações da fila</h2>
      <p>
        <Link href="/painel/fila">Voltar para a fila</Link>
      </p>
      <ConfigFila config={config} codigo={codigo} />
      <QrCodes
        titulo="QR code da entrada"
        explicacao="Imprima e coloque na entrada. O mesmo link pode ser gravado numa tag NFC. PNG é para imprimir; SVG é para gráfica."
        itens={[{ id: "fila", titulo: "Fila de espera", legenda: `Fila de espera · ${bar.data.nome}`, link }]}
        arquivo={`qr-${bar.data.slug}`}
      />
    </>
  );
}
