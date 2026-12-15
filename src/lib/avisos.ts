import "server-only";
import { db } from "./supabase";
import { avisarPremio } from "./whatsapp-envios";

/** Chamar depois que um carimbo for aprovado: se completou a cartela, deixa um aviso no painel (e manda o WhatsApp, se ligado). Nunca lança. */
export async function aoAprovarCarimbo(clienteId: string): Promise<void> {
  try {
    const banco = db();
    const { data: cl } = await banco.from("clientes").select("estabelecimento_id, nome, whatsapp").eq("id", clienteId).maybeSingle();
    if (!cl) return;
    const { data: bar } = await banco.from("estabelecimentos").select("premio, meta_fidelidade").eq("id", cl.estabelecimento_id).single();
    if (!bar) return;
    const { data: noCartao } = await banco.rpc("carimbos_no_cartao", { p_cliente: clienteId });
    if (((noCartao as number | null) ?? 0) >= bar.meta_fidelidade) {
      // Um aviso por cartela: a referência é o último resgate (ou "primeira"). O índice único impede repetir.
      const { data: ultimo } = await banco.from("resgates").select("criado_em").eq("cliente_id", clienteId).order("criado_em", { ascending: false }).limit(1).maybeSingle();
      const { error } = await banco.from("avisos").insert({
        estabelecimento_id: cl.estabelecimento_id,
        tipo: "cartela_completa",
        cliente_id: clienteId,
        cliente_nome: cl.nome,
        whatsapp: cl.whatsapp,
        premio: bar.premio?.trim() || null,
        ref: ultimo?.criado_em ?? "primeira",
      });
      if (error && error.code !== "23505") console.error("aviso:", error.code, error.message);
    }
  } catch (e) {
    console.error("aoAprovarCarimbo:", (e as Error).message);
  }
  await avisarPremio(clienteId);
}
