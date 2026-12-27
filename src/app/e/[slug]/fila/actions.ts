"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { buscarEstabelecimento } from "@/lib/dados";
import { lerEntrada } from "@/lib/fila";
import { cookieFila } from "@/lib/fila-servidor";
import { hashToken, novoToken, opcoesCookie } from "@/lib/sessao";
import { db } from "@/lib/supabase";

export type ResultadoFila = { erro: string; campo?: "nome" | "whatsapp" | "pessoas" | "codigo" | "aniversario" } | null;

const MENSAGENS: Record<string, NonNullable<ResultadoFila>> = {
  desligado: { erro: "A fila não está disponível." },
  fechada: { erro: "A fila está fechada no momento. Fale com a recepção." },
  codigo: { erro: "Código do dia incorreto. Pergunte na recepção.", campo: "codigo" },
  ja_na_fila: { erro: "Esse número já está na fila. Abra o link que você recebeu ao entrar ou fale com a recepção." },
  invalido: { erro: "Confira os dados e tente de novo." },
};

export async function entrarNaFila(_anterior: ResultadoFila, form: FormData): Promise<ResultadoFila> {
  const campos = Object.fromEntries([...form].map(([k, v]) => [k, String(v)]));
  const estabelecimento = await buscarEstabelecimento(campos.slug ?? "");
  if (!estabelecimento) return { erro: "Estabelecimento não encontrado." };

  // Folgado porque a fila inteira pode estar no mesmo Wi-Fi; segura robô e chute do código do dia.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const limite = await db().rpc("consumir_limite", { p_chave: `fila:${estabelecimento.id}:${hashToken(ip)}`, p_maximo: 30, p_segundos: 600 });
  if (limite.error) throw limite.error;
  if (!limite.data) return { erro: "Muitas tentativas. Espere alguns minutos ou fale com a recepção." };

  const lido = lerEntrada(campos, "qr");
  if ("erro" in lido) return { erro: lido.erro!, campo: lido.campo };

  const token = novoToken();
  const { data, error } = await db().rpc("fila_entrar", {
    p_estab: estabelecimento.id,
    p_nome: lido.dados.nome,
    p_whatsapp: lido.dados.whatsapp,
    p_pessoas: lido.dados.pessoas,
    p_token: token,
    p_origem: "qr",
    p_aceita: campos.promocoes === "on",
    p_codigo: campos.codigo?.trim() || null,
    p_dia: "dia" in lido.dados ? lido.dados.dia : null,
    p_mes: "mes" in lido.dados ? lido.dados.mes : null,
  });
  if (error) {
    // Sem os detalhes: a mensagem do banco pode citar o nome ou o número.
    console.error("fila_entrar:", error.code);
    return { erro: "Não deu para entrar agora. Tente de novo." };
  }
  const situacao = (data as { situacao: string }[])[0].situacao;
  if (situacao !== "ok") return MENSAGENS[situacao] ?? MENSAGENS.invalido;

  (await cookies()).set(cookieFila(estabelecimento.slug), token, opcoesCookie(60 * 60 * 18));
  redirect(`/e/${estabelecimento.slug}/fila/${token}`);
}
