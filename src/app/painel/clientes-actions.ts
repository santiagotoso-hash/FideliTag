"use server";

import { revalidatePath } from "next/cache";
import { exigirEstabelecimento } from "@/lib/auth";
import { db } from "@/lib/supabase";
import type { Retorno } from "./actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Junta cadastros do mesmo cliente no que o dono escolheu manter. O restaurante vem do login, nunca do formulário. */
export async function juntarClientes(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { banco, estabelecimentoId } = await exigirEstabelecimento();
  const manter = String(form.get("manter") ?? "");
  const todos = [...new Set(form.getAll("ids").map(String))];
  const remover = todos.filter((id) => id !== manter);
  if (!UUID.test(manter) || !todos.includes(manter) || remover.length === 0 || remover.length > 10 || !remover.every((id) => UUID.test(id))) {
    return { erro: "Escolha qual cadastro manter." };
  }

  const { data: sessao } = await banco.auth.getUser();
  const { data, error } = await db().rpc("juntar_clientes", {
    p_estab: estabelecimentoId,
    p_manter: manter,
    p_remover: remover,
    p_por: sessao.user?.email ?? null,
  });
  if (error) {
    console.error("juntarClientes:", error.code, error.message);
    return { erro: "Não deu para juntar agora. Tente de novo." };
  }
  if (data !== "ok") return { erro: "Esses cadastros mudaram. Atualize a página e confira de novo." };
  revalidatePath("/painel/clientes");
  return { ok: remover.length === 1 ? "Cadastros juntados." : `${remover.length + 1} cadastros juntados em um só.` };
}
