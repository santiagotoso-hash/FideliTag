import "server-only";
import { db } from "./supabase";

type Canal = "app" | "whatsapp_manual" | "whatsapp_api";

// Envio por canal. O "app" não envia nada: a página do cliente busca a chamada sozinha.
// O WhatsApp manual é o botão do painel, e a API oficial ainda não foi implementada.
const ENVIOS: Partial<Record<Canal, () => Promise<void>>> = {
  app: async () => {},
};

/** Ponto único de aviso ao cliente. Nunca lança: a falha de um canal não impede a chamada nem os outros. */
export async function avisarCliente(chamadaId: string): Promise<void> {
  try {
    const banco = db();
    const { data, error } = await banco
      .from("fila_chamadas")
      .select("fila_entradas!inner(estabelecimento_id)")
      .eq("id", chamadaId)
      .single();
    if (error) throw error;
    const { estabelecimento_id } = data.fila_entradas as unknown as { estabelecimento_id: string };
    const config = await banco.from("fila_config").select("canal_app").eq("estabelecimento_id", estabelecimento_id).single();
    if (config.error) throw config.error;

    const ativos: Canal[] = config.data.canal_app ? ["app"] : [];
    for (const canal of ativos) {
      let falha: string | null = null;
      try {
        await ENVIOS[canal]?.();
      } catch (e) {
        falha = (e as Error).message.slice(0, 200);
      }
      const registro = await banco.from("fila_avisos").insert({ chamada_id: chamadaId, canal, status: falha ? "erro" : "enviado", erro: falha });
      if (registro.error) console.error("fila_avisos:", registro.error.code);
    }
  } catch (e) {
    console.error("avisarCliente:", (e as { code?: string }).code ?? (e as Error).name);
  }
}
