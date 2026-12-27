import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Acessos from "@/components/admin/Acessos";
import ModuloFila from "@/components/admin/ModuloFila";
import ConfigWhatsapp from "@/components/painel/ConfigWhatsapp";
import ModoCarimbo from "@/components/painel/ModoCarimbo";
import Restaurante from "@/components/admin/Restaurante";
import Tags from "@/components/admin/Tags";
import QrCodes from "@/components/QrCodes";
import { emailsDe, exigirSuperadmin } from "@/lib/admin";
import { linkParaGravar } from "@/lib/admin-regras";
import { itensDeQr } from "@/lib/qr";
import { db } from "@/lib/supabase";
import { estadoPublico } from "@/lib/whatsapp-envios";
import { definirModoCarimboAdmin, entrarNoPainel, salvarWhatsappAdmin, testarWhatsappAdmin } from "../../../actions";

export default async function PaginaDoRestaurante({ params }: { params: Promise<{ slug: string }> }) {
  await exigirSuperadmin();
  const { slug } = await params;
  const banco = db();
  const { data: bar, error } = await banco.from("estabelecimentos").select("id, slug, nome, ativo, carimbo_automatico").eq("slug", slug).maybeSingle();
  if (error) throw error;
  if (!bar) notFound();

  const [fila, donos, tags] = await Promise.all([
    banco.from("fila_config").select("modulo_ativo").eq("estabelecimento_id", bar.id).maybeSingle().then((r) => { if (r.error) throw r.error; return r.data; }),
    banco.from("donos").select("user_id").eq("estabelecimento_id", bar.id).order("criado_em"),
    banco
      .from("tags")
      .select("id, tipo, mesa_numero, codigo_curto, uid")
      .eq("estabelecimento_id", bar.id)
      .eq("tipo", "mesa")
      .order("mesa_numero", { nullsFirst: true }),
  ]);
  if (donos.error) throw donos.error;
  if (tags.error) throw tags.error;
  const emails = await emailsDe(donos.data.map((d) => d.user_id));

  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const origem = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}`;

  const tagsComLink = tags.data.map((t) => ({
    id: t.id,
    mesa: t.mesa_numero,
    uid: t.uid,
    gravar: linkParaGravar(origem, t.codigo_curto),
  }));

  return (
    <>
      <h2>{bar.nome}</h2>
      <p className="suave">
        Página do cliente:{" "}
        <a href={`/e/${bar.slug}`} target="_blank">
          {origem}/e/{bar.slug}
        </a>
        <br />
        Garçom:{" "}
        <a href={`/garcom/${bar.slug}`} target="_blank">
          {origem}/garcom/{bar.slug}
        </a>
      </p>
      <form action={entrarNoPainel.bind(null, bar.id)} className="linha">
        <button className="acao principal">Entrar no painel do dono</button>
        <span className="suave">Abre o painel deste restaurante com as mesmas permissões do dono, para ajudar na configuração.</span>
      </form>
      <Restaurante id={bar.id} nome={bar.nome} ativo={bar.ativo} />
      <ModuloFila id={bar.id} ativo={fila?.modulo_ativo ?? false} />
      <ModoCarimbo automatico={bar.carimbo_automatico} acao={definirModoCarimboAdmin} id={bar.id} />
      <ConfigWhatsapp estado={await estadoPublico(bar.id)} salvar={salvarWhatsappAdmin} testar={testarWhatsappAdmin} id={bar.id} />
      <Acessos estabelecimentoId={bar.id} logins={donos.data.map((d) => ({ id: d.user_id, ...emails.get(d.user_id)! }))} />
      <Tags estabelecimentoId={bar.id} tags={tagsComLink} />
      <QrCodes itens={itensDeQr(origem, bar.slug, bar.nome, tags.data)} arquivo={`qr-${bar.slug}`} />
    </>
  );
}
