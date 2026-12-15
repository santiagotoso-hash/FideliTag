import { headers } from "next/headers";
import QRCode from "qrcode";
import Equipe from "@/components/painel/Equipe";
import { exigirEstabelecimento } from "@/lib/auth";

export default async function PaginaEquipe() {
  const { banco } = await exigirEstabelecimento();
  const [bar, garcons, tags] = await Promise.all([
    banco.from("estabelecimentos").select("slug").single(),
    banco.from("garcons").select("id, nome, ativo, bloqueado_ate, erros_pin").order("nome"),
    banco.from("tags").select("id, rotulo, ativo, garcom_id").eq("tipo", "carimbo").order("rotulo"),
  ]);
  for (const r of [bar, garcons, tags]) if (r.error) throw r.error;

  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const origem = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}`;
  const slug = bar.data!.slug;

  const chaveiros = await Promise.all(
    tags.data!.map(async (t) => {
      const link = `${origem}/c/${slug}/${t.rotulo}`;
      return { id: t.id, rotulo: t.rotulo!, ativo: t.ativo, garcomId: t.garcom_id, link, qr: await QRCode.toString(link, { type: "svg", margin: 2 }) };
    }),
  );
  return (
    <Equipe
      enderecoGarcom={`${origem}/garcom/${slug}`}
      chaveiros={chaveiros}
      garcons={garcons.data!.map((g) => ({
        id: g.id,
        nome: g.nome,
        ativo: g.ativo,
        bloqueado: g.erros_pin >= 15 || (!!g.bloqueado_ate && new Date(g.bloqueado_ate) > new Date()),
      }))}
    />
  );
}
