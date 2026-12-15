"use server";

import { revalidatePath } from "next/cache";
import { exigirEstabelecimento } from "@/lib/auth";
import { lerHorarios } from "@/lib/horario";
import { hashPin, pinValido } from "@/lib/pin";
import { db } from "@/lib/supabase";
import type { Retorno } from "./actions";

// O estabelecimento vem do login; todo update filtra por ele.
const texto = (form: FormData, nome: string) => String(form.get(nome) ?? "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const falhou = { erro: "Não deu para salvar agora. Tente de novo." };
const atualizarTela = () => revalidatePath("/painel", "layout");

async function garcomDaCasa(estabelecimentoId: string, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const { data } = await db().from("garcons").select("id").eq("id", id).eq("estabelecimento_id", estabelecimentoId).maybeSingle();
  return !!data;
}

export async function criarGarcom(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const nome = texto(form, "nome");
  const pin = texto(form, "pin");
  if (nome.length < 2 || nome.length > 40) return { erro: "Digite o nome do garçom." };
  if (!pinValido(pin)) return { erro: "O PIN tem de 4 a 6 números." };
  const { error } = await db().from("garcons").insert({ estabelecimento_id: estabelecimentoId, nome, pin_hash: hashPin(pin) });
  if (error) return error.code === "23505" ? { erro: "Já existe um garçom com esse nome." } : falhou;
  atualizarTela();
  return { ok: `${nome} cadastrado.` };
}

/** PIN novo também desbloqueia e derruba as sessões abertas. */
export async function definirPin(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const id = texto(form, "id");
  const pin = texto(form, "pin");
  if (!pinValido(pin)) return { erro: "O PIN tem de 4 a 6 números." };
  if (!(await garcomDaCasa(estabelecimentoId, id))) return falhou;
  const { error } = await db().from("garcons").update({ pin_hash: hashPin(pin), erros_pin: 0, bloqueado_ate: null }).eq("id", id);
  if (error) return falhou;
  await db().from("garcom_sessoes").delete().eq("garcom_id", id);
  atualizarTela();
  return { ok: "PIN trocado." };
}

export async function ativarGarcom(id: string, ativo: boolean): Promise<void> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  if (!(await garcomDaCasa(estabelecimentoId, id))) return;
  const { error } = await db().from("garcons").update({ ativo }).eq("id", id);
  if (error) throw error;
  if (!ativo) await db().from("garcom_sessoes").delete().eq("garcom_id", id);
  atualizarTela();
}

export async function criarChaveiro(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const garcom = texto(form, "garcom");
  if (garcom && !(await garcomDaCasa(estabelecimentoId, garcom))) return falhou;
  const banco = db();
  const atuais = await banco.from("tags").select("rotulo").eq("estabelecimento_id", estabelecimentoId).not("rotulo", "is", null);
  if (atuais.error) return falhou;
  const numero = Math.max(0, ...atuais.data.map((t) => Number(t.rotulo?.match(/^G(\d+)$/)?.[1] ?? 0))) + 1;
  const rotulo = `G${String(numero).padStart(2, "0")}`;
  const { error } = await banco.from("tags").insert({ estabelecimento_id: estabelecimentoId, tipo: "carimbo", rotulo, garcom_id: garcom || null });
  if (error) return falhou;
  atualizarTela();
  return { ok: `Chaveiro ${rotulo} criado. Grave o link dele na tag.` };
}

export async function vincularChaveiro(tagId: string, garcomId: string): Promise<void> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  if (!UUID.test(tagId) || (garcomId && !(await garcomDaCasa(estabelecimentoId, garcomId)))) return;
  const { error } = await db()
    .from("tags")
    .update({ garcom_id: garcomId || null })
    .eq("id", tagId)
    .eq("estabelecimento_id", estabelecimentoId)
    .eq("tipo", "carimbo");
  if (error) throw error;
  atualizarTela();
}

export async function ativarChaveiro(tagId: string, ativo: boolean): Promise<void> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  if (!UUID.test(tagId)) return;
  const { error } = await db().from("tags").update({ ativo }).eq("id", tagId).eq("estabelecimento_id", estabelecimentoId).eq("tipo", "carimbo");
  if (error) throw error;
  atualizarTela();
}

export async function salvarHorarios(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const lido = lerHorarios(Object.fromEntries([...form].map(([k, v]) => [k, String(v)])));
  if ("erro" in lido) return { erro: lido.erro };
  const { error } = await db().from("estabelecimentos").update({ horarios: lido.dados }).eq("id", estabelecimentoId);
  if (error) return falhou;
  atualizarTela();
  return { ok: Object.keys(lido.dados).length ? "Horários salvos." : "Sem horários: o carimbo vale a qualquer hora." };
}
