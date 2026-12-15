"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { lerAniversario, mesmoPrimeiroNome, normalizarWhatsApp } from "@/lib/cadastro";
import { buscarEstabelecimento, clienteDoAparelho } from "@/lib/dados";
import { buscarChaveiro, dentroDoLimite, pedirCarimbo } from "@/lib/pedido";
import { cookieCliente, cookieToque, hashToken, novoToken, opcoesCookie } from "@/lib/sessao";
import { db } from "@/lib/supabase";

export type ResultadoCadastro = { erro: string; campo?: "nome" | "whatsapp" | "aniversario"; duplicado?: true } | null;

const texto = (form: FormData, nome: string) => String(form.get(nome) ?? "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Alguém no mesmo restaurante com o mesmo primeiro nome e aniversário, mas com OUTRO WhatsApp (erro de digitação, ou outro número da mesma pessoa). */
async function possivelDuplicado(estabelecimentoId: string, nome: string, whatsapp: string, dia: number, mes: number) {
  const { data, error } = await db()
    .from("clientes")
    .select("nome, whatsapp")
    .eq("estabelecimento_id", estabelecimentoId)
    .eq("aniversario_dia", dia)
    .eq("aniversario_mes", mes);
  if (error) throw error;
  // Mesmo número = mesmo cliente: é o reconhecimento normal, não um aviso.
  if (data.some((c) => c.whatsapp === whatsapp)) return null;
  return data.find((c) => mesmoPrimeiroNome(c.nome, nome)) ?? null;
}

export async function cadastrar(_anterior: ResultadoCadastro, form: FormData): Promise<ResultadoCadastro> {
  const nome = texto(form, "nome").replace(/\s+/g, " ");
  if (nome.length < 2 || nome.length > 80) return { erro: "Digite seu nome.", campo: "nome" };

  const whatsapp = normalizarWhatsApp(texto(form, "whatsapp"));
  if (!whatsapp) return { erro: "Confira o WhatsApp com DDD.", campo: "whatsapp" };

  const aniversario = lerAniversario(texto(form, "dia"), texto(form, "mes"));
  if (aniversario === "invalido") return { erro: "Confira o dia e o mês do aniversário.", campo: "aniversario" };
  if (aniversario === null) return { erro: "Informe o dia e o mês do seu aniversário.", campo: "aniversario" };

  const estabelecimento = await buscarEstabelecimento(texto(form, "slug"));
  if (!estabelecimento) return { erro: "Estabelecimento não encontrado." };

  // Aviso, não bloqueio: "Cadastrar mesmo assim" reenvia com confirmado=1.
  if (form.get("confirmado") !== "1") {
    const parecido = await possivelDuplicado(estabelecimento.id, nome, whatsapp, aniversario.dia, aniversario.mes);
    if (parecido) {
      return {
        erro: `Já existe um cadastro com esse nome e aniversário, com WhatsApp terminado em ${parecido.whatsapp.slice(-4)}. Se é você, corrija o número acima. Se é outra pessoa, toque em "Cadastrar mesmo assim".`,
        campo: "whatsapp",
        duplicado: true,
      };
    }
  }

  const jar = await cookies();
  const toque = jar.get(cookieToque(estabelecimento.slug))?.value;
  const token = novoToken();

  const { data: clienteId, error } = await db().rpc("cadastrar_cliente", {
    p_estabelecimento_id: estabelecimento.id,
    p_nome: nome,
    p_whatsapp: whatsapp,
    p_dia: aniversario.dia,
    p_mes: aniversario.mes,
    p_aceita: form.get("promocoes") === "on",
    p_token_hash: hashToken(token),
    p_toque_id: toque && UUID.test(toque) ? toque : null,
  });
  if (error) {
    console.error("cadastrar_cliente:", error.code, error.message);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }

  jar.set(cookieCliente(estabelecimento.slug), token, opcoesCookie(60 * 60 * 24 * 365));

  // Chegou pelo chaveiro: o pedido de carimbo sai logo depois do cadastro.
  const chaveiro = texto(form, "chaveiro") ? await buscarChaveiro(estabelecimento.slug, texto(form, "chaveiro")) : null;
  if (chaveiro) redirect(await pedirCarimbo(chaveiro, clienteId as string, "chaveiro"));
  return null;
}

export async function sair(slug: string): Promise<void> {
  const jar = await cookies();
  const token = jar.get(cookieCliente(slug))?.value;
  if (!token) return;
  const { error } = await db().from("aparelhos").delete().eq("token_hash", hashToken(token));
  if (error) throw error;
  jar.delete(cookieCliente(slug));
  jar.delete(cookieToque(slug));
}

export async function pedirPeloCodigo(_anterior: string | null, form: FormData): Promise<string | null> {
  const slug = texto(form, "slug");
  const estabelecimento = await buscarEstabelecimento(slug);
  if (!estabelecimento) return "Estabelecimento não encontrado.";
  const token = (await cookies()).get(cookieCliente(estabelecimento.slug))?.value;
  if (!(await dentroDoLimite(token))) return "Muitas tentativas. Espere um minuto.";
  const cliente = await clienteDoAparelho(estabelecimento.id, token);
  if (!cliente) return "Faça o seu cadastro primeiro.";
  const chaveiro = await buscarChaveiro(estabelecimento.slug, texto(form, "codigo"));
  if (!chaveiro) return "Código não encontrado. Confira no chaveiro do garçom.";
  redirect(await pedirCarimbo(chaveiro, cliente.id, "pin"));
}
