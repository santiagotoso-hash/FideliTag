"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirEstabelecimento } from "@/lib/auth";
import { formatoDaImagem, MAX_BYTES } from "@/lib/imagem";
import { db } from "@/lib/supabase";
import type { Retorno } from "./actions";

// Em todas as ações o estabelecimento vem do login, nunca do formulário.

export async function criarPromocao(form: FormData): Promise<Retorno> {
  const { estabelecimentoId } = await exigirEstabelecimento();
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
  const { error } = await banco.from("promocoes").insert({ estabelecimento_id: estabelecimentoId, imagem_path: caminho, mensagem });
  if (error) {
    console.error("criarPromocao:", error.code, error.message);
    await banco.storage.from("imagens").remove([caminho]);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }
  revalidatePath("/painel/clientes");
  return { ok: "Promoção pronta. Agora envie para os clientes abaixo." };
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
