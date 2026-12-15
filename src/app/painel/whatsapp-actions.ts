"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { exigirEstabelecimento } from "@/lib/auth";
import { enviarPromocao, enviarTeste, gravarConfig } from "@/lib/whatsapp-envios";
import type { Retorno } from "./actions";

// O restaurante vem do login, nunca do formulário.

export async function salvarWhatsapp(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const r = await gravarConfig(estabelecimentoId!, form);
  revalidatePath("/painel/whatsapp");
  revalidatePath("/painel/clientes");
  return r;
}

export async function testarWhatsapp(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  return enviarTeste(estabelecimentoId!, String(form.get("telefone") ?? ""));
}

/** Envia a promoção em lotes. Cada clique manda até 20 e diz quantos faltam. */
export async function enviarPromocaoWhatsapp(promocaoId: string): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const cabecalho = await headers();
  const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
  const endereco = `${cabecalho.get("x-forwarded-proto") ?? "https"}://${host}/p/${promocaoId}`;
  const r = await enviarPromocao(estabelecimentoId!, promocaoId, endereco);
  revalidatePath("/painel/clientes");
  if (r.erro) return { erro: r.erro };
  if (r.enviados === 0 && r.falhas === 0) return { ok: "Todos já receberam esta promoção." };
  const partes = [`${r.enviados} enviada${r.enviados === 1 ? "" : "s"}`];
  if (r.falhas) partes.push(`${r.falhas} com erro${r.motivo ? ` (${r.motivo})` : ""}`);
  if (r.restantes) partes.push(`faltam ${r.restantes}: clique de novo para continuar`);
  return r.falhas && !r.enviados ? { erro: partes.join(" · ") } : { ok: partes.join(" · ") };
}
