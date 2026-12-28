import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AoVivo from "@/components/fila/AoVivo";
import { buscarEstabelecimento } from "@/lib/dados";
import { REGRAS_FILA } from "@/lib/fila-regras";
import { configFila, estadoDaFila, TOKEN } from "@/lib/fila-servidor";
import { urlImagem } from "@/lib/imagem";
import { db } from "@/lib/supabase";

type Props = { params: Promise<{ slug: string; token: string }> };

export const metadata: Metadata = { title: "Sua vez na fila", referrer: "no-referrer" };

export default async function MinhaVez({ params }: Props) {
  const { slug, token } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar || !TOKEN.test(token)) notFound();
  // O link precisa ser deste restaurante.
  const { data, error } = await db().from("fila_entradas").select("id").eq("token", token).eq("estabelecimento_id", bar.id).maybeSingle();
  if (error) throw error;
  const estado = data && (await estadoDaFila(token));
  if (!estado) notFound();
  const config = await configFila(bar.id);

  return <AoVivo slug={slug} token={token} nome={bar.nome} cardapio={bar.cardapio} linkCardapio={bar.link_cardapio} inicial={estado} alerta={config?.canal_app ?? true} regras={REGRAS_FILA[bar.slug]} maxPessoas={config?.max_pessoas ?? 20} logo={urlImagem(bar.logo_path)} foto={urlImagem(bar.foto_path)} />;
}
