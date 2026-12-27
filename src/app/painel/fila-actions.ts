"use server";

import { revalidatePath } from "next/cache";
import { exigirEstabelecimento } from "@/lib/auth";
import { lerConfigFila } from "@/lib/fila";
import { configFila } from "@/lib/fila-servidor";
import { db } from "@/lib/supabase";
import type { Retorno } from "./actions";

export async function salvarConfigFila(_anterior: Retorno, form: FormData): Promise<Retorno> {
  // O restaurante vem do login, nunca do formulário.
  const { estabelecimentoId } = await exigirEstabelecimento();
  if (!(await configFila(estabelecimentoId))) return { erro: "A fila não está disponível." };
  const lido = lerConfigFila(Object.fromEntries([...form].map(([k, v]) => [k, String(v)])));
  if ("erro" in lido) return { erro: lido.erro };
  // Código do dia: só grava se foi trocado na tela. Amanhã o sistema sorteia outro.
  const codigo = String(form.get("codigo") ?? "").trim();
  let novoCodigo = {};
  if (codigo && codigo !== String(form.get("codigo_atual") ?? "")) {
    if (!/^\d{4}$/.test(codigo)) return { erro: "O código do dia tem 4 números." };
    const bar = await db().from("estabelecimentos").select("fuso").eq("id", estabelecimentoId).single();
    if (bar.error) return { erro: "Não deu para salvar agora. Tente de novo." };
    novoCodigo = { codigo_dia: codigo, codigo_data: new Date().toLocaleDateString("en-CA", { timeZone: bar.data.fuso }) };
  }
  const { error } = await db().from("fila_config").update({ ...lido.dados, ...novoCodigo }).eq("estabelecimento_id", estabelecimentoId);
  if (error) {
    console.error("salvarConfigFila:", error.code, error.message);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }
  revalidatePath("/painel", "layout");
  return { ok: "Salvo." };
}
