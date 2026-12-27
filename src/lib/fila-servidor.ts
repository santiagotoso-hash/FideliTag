import "server-only";
import { db } from "./supabase";

/** Cookie que leva o aparelho de volta à própria entrada. Não tem relação com o cadastro da fidelidade. */
export const cookieFila = (slug: string) => `nfc_fila_${slug}`;
export const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;

export async function configFila(estabelecimentoId: string) {
  const { data, error } = await db()
    .from("fila_config")
    .select("modulo_ativo, aberta, prazo_min, extra_min, ausencias_limite, max_pessoas, exigir_codigo, canal_app, canal_whatsapp_manual")
    .eq("estabelecimento_id", estabelecimentoId)
    .maybeSingle();
  if (error) throw error;
  return data?.modulo_ativo ? data : null;
}

export async function gruposEsperando(estabelecimentoId: string): Promise<number> {
  const { count, error } = await db()
    .from("fila_entradas")
    .select("id", { count: "exact", head: true })
    .eq("estabelecimento_id", estabelecimentoId)
    .eq("status", "aguardando");
  if (error) throw error;
  return count ?? 0;
}

export type EstadoFila = {
  status: "pendente" | "aguardando" | "chamado" | "sentado" | "desistiu" | "removido";
  pessoas: number;
  entrou_em: string;
  ausencias: number;
  agora: string;
  posicao: number | null;
  chamada: { id: string; prazo_em: string; vindo: boolean } | null;
};

/** Só a própria entrada, achada pelo token do link. Nulo se não existe ou o módulo está desligado. */
export async function estadoDaFila(token: string): Promise<EstadoFila | null> {
  if (!TOKEN.test(token)) return null;
  const { data, error } = await db().rpc("fila_estado", { p_token: token });
  if (error) throw error;
  return data as EstadoFila | null;
}
