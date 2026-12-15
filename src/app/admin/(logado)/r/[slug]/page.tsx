import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import Acessos from "@/components/admin/Acessos";
import Restaurante from "@/components/admin/Restaurante";
import Tags from "@/components/admin/Tags";
import { emailsDe, exigirSuperadmin } from "@/lib/admin";
import { linkParaGravar } from "@/lib/admin-regras";
import { db } from "@/lib/supabase";

export default async function PaginaDoRestaurante({ params }: { params: Promise<{ slug: string }> }) {
  await exigirSuperadmin();
  const { slug } = await params;
  const banco = db();
  const { data: bar, error } = await banco.from("estabelecimentos").select("id, slug, nome, ativo").eq("slug", slug).maybeSingle();
  if (error) throw error;
  if (!bar) notFound();

  const [donos, tags] = await Promise.all([
    banco.from("donos").select("user_id").eq("estabelecimento_id", bar.id).order("criado_em"),
    banco
      .from("tags")
      .select("id, tipo, mesa_numero, codigo_curto, uid")
      .eq("estabelecimento_id", bar.id)
      .in("tipo", ["mesa", "balcao"])
      .order("mesa_numero", { nullsFirst: true }),
  ]);
  if (donos.error) throw donos.error;
  if (tags.error) throw tags.error;
  const emails = await emailsDe(donos.data.map((d) => d.user_id));

  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const origem = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}`;

  const tagsComLink = await Promise.all(
    tags.data.map(async (t) => {
      const link = `${origem}/t/${t.codigo_curto}`;
      return {
        id: t.id,
        tipo: t.tipo as "mesa" | "balcao",
        mesa: t.mesa_numero,
        uid: t.uid,
        link,
        gravar: linkParaGravar(origem, t.codigo_curto),
        qr: await QRCode.toString(link, { type: "svg", margin: 2 }),
      };
    }),
  );

  return (
    <>
      <h2>{bar.nome}</h2>
      <p className="suave">
        Página do cliente:{" "}
        <a href={`/e/${bar.slug}`} target="_blank">
          {origem}/e/{bar.slug}
        </a>
        <br />
        Painel do dono: {origem}/painel · Garçom: {origem}/garcom/{bar.slug}
      </p>
      <Restaurante id={bar.id} nome={bar.nome} ativo={bar.ativo} />
      <Acessos estabelecimentoId={bar.id} logins={donos.data.map((d) => ({ id: d.user_id, ...emails.get(d.user_id)! }))} />
      <Tags estabelecimentoId={bar.id} tags={tagsComLink} />
    </>
  );
}
