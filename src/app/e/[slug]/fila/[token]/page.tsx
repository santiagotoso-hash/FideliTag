import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AoVivo from "@/components/fila/AoVivo";
import { buscarEstabelecimento } from "@/lib/dados";
import { estadoDaFila, TOKEN } from "@/lib/fila-servidor";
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

  return <AoVivo slug={slug} token={token} nome={bar.nome} cardapio={bar.cardapio} inicial={estado} />;
}
