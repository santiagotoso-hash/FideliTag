import { headers } from "next/headers";
import QrCodes from "@/components/QrCodes";
import { exigirEstabelecimento } from "@/lib/auth";
import { itensDeQr } from "@/lib/qr";

export default async function PaginaQrCodes() {
  // O RLS já limita a consulta ao restaurante de quem está logado (dono ou supervisor).
  const { banco } = await exigirEstabelecimento();
  const [bar, tags] = await Promise.all([
    banco.from("estabelecimentos").select("slug, nome").single(),
    banco.from("tags").select("tipo, mesa_numero, codigo_curto").in("tipo", ["mesa", "balcao"]),
  ]);
  if (bar.error) throw bar.error;
  if (tags.error) throw tags.error;

  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const origem = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}`;
  return <QrCodes itens={itensDeQr(origem, bar.data.slug, bar.data.nome, tags.data)} arquivo={`qr-${bar.data.slug}`} />;
}
