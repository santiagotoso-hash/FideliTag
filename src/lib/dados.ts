import "server-only";
import { cache } from "react";
import { db } from "./supabase";
import { hashToken } from "./sessao";
import type { Cliente, Estabelecimento } from "./tipos";

export const buscarEstabelecimento = cache(async (slug: string): Promise<Estabelecimento | null> => {
  const { data, error } = await db()
    .from("estabelecimentos")
    .select("id, slug, nome, slogan, instagram, whatsapp, link_avaliacao, link_cardapio, meta_fidelidade, premio, cardapio, logo_path, foto_path")
    .eq("slug", slug)
    .eq("ativo", true)
    .maybeSingle();
  if (error) throw error;
  return data as Estabelecimento | null;
});

/** Cliente ligado ao cookie deste aparelho, neste estabelecimento. */
export async function clienteDoAparelho(estabelecimentoId: string, token: string | undefined) {
  if (!token) return null;
  const { data, error } = await db()
    .from("aparelhos")
    .select("clientes!inner(id, nome, estabelecimento_id)")
    .eq("token_hash", hashToken(token))
    .eq("clientes.estabelecimento_id", estabelecimentoId)
    .maybeSingle();
  if (error) throw error;
  return data ? (data.clientes as unknown as { id: string; nome: string }) : null;
}

/** Cartão do cliente lembrado. Só nome, contagem e código do prêmio vão ao navegador. */
export async function buscarCliente(estabelecimentoId: string, token: string | undefined): Promise<Cliente | null> {
  const cliente = await clienteDoAparelho(estabelecimentoId, token);
  if (!cliente) return null;
  const banco = db();
  const [carimbos, codigo] = await Promise.all([
    banco.rpc("carimbos_no_cartao", { p_cliente: cliente.id }),
    banco.rpc("codigo_do_premio", { p_cliente: cliente.id }),
  ]);
  if (carimbos.error) throw carimbos.error;
  if (codigo.error) throw codigo.error;
  return { nome: cliente.nome, carimbos: carimbos.data as number, codigoPremio: codigo.data as string | null };
}
