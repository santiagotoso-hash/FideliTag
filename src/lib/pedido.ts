import "server-only";
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { abertoAgora, type Horarios } from "./horario";
import { cookieToque, hashToken } from "./sessao";
import { db } from "./supabase";
import { avisarPremio } from "./whatsapp-envios";

export type Chaveiro = {
  tagId: string;
  estabelecimentoId: string;
  slug: string;
  horarios: Horarios;
  fuso: string;
};

/** Chaveiro ativo (e de garçom ativo) pelo rótulo, ex. G01. */
export async function buscarChaveiro(slug: string, rotulo: string): Promise<Chaveiro | null> {
  const codigo = rotulo.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(codigo)) return null;
  const { data, error } = await db()
    .from("tags")
    .select("id, estabelecimento_id, ativo, garcons(ativo), estabelecimentos!inner(slug, ativo, horarios, fuso)")
    .eq("rotulo", codigo)
    .eq("tipo", "carimbo")
    .eq("estabelecimentos.slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const bar = data.estabelecimentos as unknown as { ativo: boolean; horarios: Horarios; fuso: string };
  const garcom = data.garcons as unknown as { ativo: boolean } | null;
  if (!data.ativo || !bar.ativo || garcom?.ativo === false) return null;
  return { tagId: data.id, estabelecimentoId: data.estabelecimento_id, slug, horarios: bar.horarios, fuso: bar.fuso };
}

/** Limite por IP (folgado: o Wi-Fi do bar é um só) e por aparelho. */
export async function dentroDoLimite(token: string | undefined): Promise<boolean> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const pedidos = [db().rpc("consumir_limite", { p_chave: `c:ip:${hashToken(ip)}`, p_maximo: 120, p_segundos: 60 })];
  if (token) pedidos.push(db().rpc("consumir_limite", { p_chave: `c:ap:${hashToken(token)}`, p_maximo: 12, p_segundos: 60 }));
  const respostas = await Promise.all(pedidos);
  for (const r of respostas) if (r.error) throw r.error;
  return respostas.every((r) => r.data === true);
}

export type Situacao = "novo" | "pendente" | "hoje" | "completo" | "desativado" | "fechado";

/** Cria (ou reaproveita) o pedido de carimbo. Devolve o caminho da tela do cliente. */
export async function pedirCarimbo(chaveiro: Chaveiro, clienteId: string, origem: "chaveiro" | "pin"): Promise<string> {
  const tela = (id: string) => `/${chaveiro.slug}/carimbo/${id}`;
  if (!abertoAgora(chaveiro.horarios, chaveiro.fuso)) return tela("fechado");

  // Mesa: a do último toque deste aparelho, se houver.
  const toque = (await cookies()).get(cookieToque(chaveiro.slug))?.value;
  let mesa: number | null = null;
  if (toque && /^[0-9a-f-]{36}$/i.test(toque)) {
    const { data } = await db().from("toques").select("tags!inner(mesa_numero, estabelecimento_id)").eq("id", toque).maybeSingle();
    const tag = data?.tags as unknown as { mesa_numero: number | null; estabelecimento_id: string } | undefined;
    if (tag?.estabelecimento_id === chaveiro.estabelecimentoId) mesa = tag.mesa_numero;
  }

  const { data, error } = await db().rpc("criar_pedido", {
    p_id: randomBytes(24).toString("base64url"),
    p_tag: chaveiro.tagId,
    p_cliente: clienteId,
    p_mesa: mesa,
    p_origem: origem,
  });
  if (error) throw error;
  const [resultado] = data as { pedido_id: string | null; situacao: Situacao }[];
  // Carimbo automático pode completar a cartela: avisa o prêmio depois de responder ao cliente.
  after(() => avisarPremio(clienteId));
  return tela(resultado.pedido_id ?? resultado.situacao);
}
