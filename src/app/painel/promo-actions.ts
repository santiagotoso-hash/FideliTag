"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirEstabelecimento } from "@/lib/auth";
import { formatoDaImagem, MAX_BYTES } from "@/lib/imagem";
import { todas } from "@/lib/painel-dados";
import { db } from "@/lib/supabase";
import type { Retorno } from "./actions";

// Em todas as ações o estabelecimento vem do login, nunca do formulário.

export async function criarPromocao(form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const titulo = String(form.get("titulo") ?? "").trim();
  if (!titulo || titulo.length > 80) return { erro: "Dê um título à promoção (até 80 letras)." };
  const mensagem = String(form.get("mensagem") ?? "").trim();
  if (!mensagem || mensagem.length > 500) return { erro: "Escreva a mensagem (até 500 letras)." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof Blob)) return { erro: "Escolha a imagem da promoção." };
  if (arquivo.size > MAX_BYTES) return { erro: "A imagem passa de 2 MB. Use uma menor." };
  const conteudo = new Uint8Array(await arquivo.arrayBuffer());
  const formato = formatoDaImagem(conteudo);
  if (!formato) return { erro: "Use uma imagem JPG, PNG ou WebP." };

  const banco = db();
  const caminho = `${estabelecimentoId}/promo-${randomUUID()}.${formato}`;
  const envio = await banco.storage.from("imagens").upload(caminho, conteudo, { contentType: `image/${formato}`, cacheControl: "31536000" });
  if (envio.error) {
    console.error("criarPromocao:", envio.error.message);
    return { erro: "Não deu para enviar a imagem. Tente de novo." };
  }
  // As promoções antigas continuam guardadas: os links já enviados seguem abrindo.
  const { error } = await banco.from("promocoes").insert({ estabelecimento_id: estabelecimentoId, imagem_path: caminho, titulo, mensagem });
  if (error) {
    console.error("criarPromocao:", error.code, error.message);
    await banco.storage.from("imagens").remove([caminho]);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }
  revalidatePath("/painel/clientes");
  return { ok: "Promoção criada. Toque no cartão dela para enviar aos clientes." };
}

export async function marcarEnvio(promocaoId: string, clienteId: string): Promise<void> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const banco = db();
  const [promocao, cliente] = await Promise.all([
    banco.from("promocoes").select("id").eq("id", promocaoId).eq("estabelecimento_id", estabelecimentoId).maybeSingle(),
    banco.from("clientes").select("id").eq("id", clienteId).eq("estabelecimento_id", estabelecimentoId).maybeSingle(),
  ]);
  if (!promocao.data || !cliente.data) return;
  const { error } = await banco.from("promocao_envios").upsert({ promocao_id: promocaoId, cliente_id: clienteId });
  if (error) console.error("marcarEnvio:", error.code, error.message);
  revalidatePath("/painel/clientes");
}

/** Cliente pediu para sair: deixa de aparecer em promoções e na exportação de quem aceitou. */
export async function retirarConsentimento(clienteId: string): Promise<void> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const { error } = await db()
    .from("clientes")
    .update({ aceita_promocoes: false })
    .eq("id", clienteId)
    .eq("estabelecimento_id", estabelecimentoId);
  if (error) throw error;
  revalidatePath("/painel", "layout");
}

export type Destinatario = { id: string; nome: string; whatsapp: string; enviado: boolean };

/** Quem aceitou promoções e se já recebeu esta (chamado ao abrir o cartão da promoção). */
export async function destinatariosDaPromocao(promocaoId: string): Promise<Destinatario[]> {
  const { estabelecimentoId } = await exigirEstabelecimento();
  const banco = db();
  const { data: promocao } = await banco.from("promocoes").select("id").eq("id", promocaoId).eq("estabelecimento_id", estabelecimentoId).maybeSingle();
  if (!promocao) return [];
  const [aceitaram, envios] = await Promise.all([
    todas<{ id: string; nome: string; whatsapp: string }>((de, ate) =>
      banco.from("clientes").select("id, nome, whatsapp").eq("estabelecimento_id", estabelecimentoId).eq("aceita_promocoes", true).order("nome").order("id").range(de, ate),
    ),
    todas<{ cliente_id: string }>((de, ate) =>
      banco.from("promocao_envios").select("cliente_id").eq("promocao_id", promocaoId).order("cliente_id").range(de, ate),
    ),
  ]);
  const abertos = new Set(envios.map((e) => e.cliente_id));
  return aceitaram.map((c) => ({ ...c, enviado: abertos.has(c.id) }));
}
