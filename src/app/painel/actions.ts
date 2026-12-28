"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEstabelecimento, sessaoDoDono } from "@/lib/auth";
import { formatoDaImagem, MAX_BYTES, type TipoImagem } from "@/lib/imagem";
import { lerAjustes } from "@/lib/painel";
import { db } from "@/lib/supabase";

export type Retorno = { erro?: string; ok?: string } | null;

export async function entrar(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const banco = await sessaoDoDono();
  const { error } = await banco.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("senha") ?? ""),
  });
  if (error) {
    if (error.status === 429) return { erro: "Muitas tentativas. Espere um pouco." };
    if (error.code !== "invalid_credentials") console.error("entrar:", error.code, error.message);
    return { erro: "E-mail ou senha incorretos." };
  }
  redirect("/painel");
}

export async function sairDoPainel() {
  const banco = await sessaoDoDono();
  const { data } = await banco.auth.getUser();
  if (data.user) await db().from("admin_visitas").delete().eq("user_id", data.user.id); // se for superadmin visitando
  await banco.auth.signOut();
  redirect("/painel/entrar");
}

export async function salvarAjustes(_anterior: Retorno, form: FormData): Promise<Retorno> {
  // O id vem do vínculo do usuário logado, nunca do formulário.
  const { estabelecimentoId } = await exigirEstabelecimento();
  // Cada aba envia só uma parte: o que não veio fica como está.
  const atual = await db()
    .from("estabelecimentos")
    .select("nome, slogan, instagram, whatsapp, link_avaliacao, link_cardapio, meta_fidelidade, premio, cardapio")
    .eq("id", estabelecimentoId)
    .single();
  if (atual.error) return { erro: "Não deu para salvar agora. Tente de novo." };
  const salvos = Object.entries(atual.data).map(([k, v]) => [k, k === "cardapio" ? JSON.stringify(v) : String(v ?? "")]);
  const enviados = [...form].map(([k, v]) => [k, String(v)]);
  const resultado = lerAjustes(Object.fromEntries([...salvos, ...enviados]));
  if ("erro" in resultado) return { erro: resultado.erro };

  const { error } = await db().from("estabelecimentos").update(resultado.dados).eq("id", estabelecimentoId);
  if (error) {
    console.error("salvarAjustes:", error.code, error.message);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }
  revalidatePath("/painel", "layout");
  return { ok: "Salvo. A página do bar já mostra as mudanças." };
}

export async function definirModoCarimbo(_anterior: Retorno, form: FormData): Promise<Retorno> {
  // O id vem do vínculo do usuário logado, nunca do formulário.
  const { estabelecimentoId } = await exigirEstabelecimento();
  const automatico = form.get("modo") === "automatico";
  const { error } = await db().from("estabelecimentos").update({ carimbo_automatico: automatico }).eq("id", estabelecimentoId);
  if (error) {
    console.error("definirModoCarimbo:", error.code, error.message);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }
  revalidatePath("/painel", "layout");
  return { ok: automatico ? "Carimbo automático ligado." : "Agora o garçom aprova cada carimbo." };
}

/** Grava o novo caminho (ou null) e apaga o arquivo anterior. */
async function trocarImagem(estabelecimentoId: string, tipo: TipoImagem, caminho: string | null): Promise<boolean> {
  const banco = db();
  const coluna = tipo === "logo" ? "logo_path" : "foto_path";
  const antes = await banco.from("estabelecimentos").select("logo_path, foto_path").eq("id", estabelecimentoId).single();
  if (antes.error) return false;
  const { error } = await banco.from("estabelecimentos").update({ [coluna]: caminho }).eq("id", estabelecimentoId);
  if (error) return false;
  const velho = antes.data[coluna];
  if (velho) await banco.storage.from("imagens").remove([velho]);
  revalidatePath("/painel", "layout");
  return true;
}

export async function enviarImagem(form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const tipo = form.get("tipo");
  const arquivo = form.get("arquivo");
  if ((tipo !== "logo" && tipo !== "foto") || !(arquivo instanceof Blob)) return { erro: "Envio inválido." };
  if (arquivo.size > MAX_BYTES) return { erro: "A imagem passa de 2 MB. Use uma menor." };

  const conteudo = new Uint8Array(await arquivo.arrayBuffer());
  const formato = formatoDaImagem(conteudo);
  if (!formato) return { erro: "Use uma imagem JPG, PNG ou WebP." };

  // Nome novo a cada envio, para o celular do cliente não mostrar a antiga em cache.
  const caminho = `${estabelecimentoId}/${tipo}-${randomUUID()}.${formato}`;
  const envio = await db().storage.from("imagens").upload(caminho, conteudo, { contentType: `image/${formato}`, cacheControl: "31536000" });
  if (envio.error) {
    console.error("enviarImagem:", envio.error.message);
    return { erro: "Não deu para enviar agora. Tente de novo." };
  }
  if (!(await trocarImagem(estabelecimentoId, tipo, caminho))) return { erro: "Não deu para salvar agora. Tente de novo." };
  return { ok: "Imagem salva. A página do bar já mostra." };
}

export async function removerImagem(tipo: TipoImagem): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  if (tipo !== "logo" && tipo !== "foto") return { erro: "Envio inválido." };
  return (await trocarImagem(estabelecimentoId, tipo, null)) ? { ok: "Imagem removida." } : { erro: "Não deu para remover agora." };
}

/** Marca todos os avisos como vistos por este login. */
export async function marcarAvisosVistos(): Promise<void> {
  const { userId } = await exigirEstabelecimento();
  const { error } = await db().from("avisos_visto").upsert({ user_id: userId, visto_em: new Date().toISOString() });
  if (error) console.error("marcarAvisosVistos:", error.code, error.message);
  revalidatePath("/painel", "layout");
}
