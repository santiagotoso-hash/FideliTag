import { after, NextResponse, type NextRequest } from "next/server";
import { atorDaRequisicao } from "@/lib/ator";
import { lerEntrada, mensagemFila } from "@/lib/fila";
import { avisarCliente } from "@/lib/fila-avisos";
import { configFila } from "@/lib/fila-servidor";
import { novoToken } from "@/lib/sessao";
import { db } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Monta o link do wa.me de um grupo chamado. Registra como "aberto": não há como saber se foi enviado. */
async function abrirWhatsapp(request: NextRequest, estabelecimentoId: string, entradaId: string) {
  const banco = db();
  const { data, error } = await banco
    .from("fila_entradas")
    .select("nome, pessoas, token, clientes(whatsapp), estabelecimentos!inner(nome, slug), fila_chamadas(id, prazo_em, resultado)")
    .eq("id", entradaId)
    .eq("estabelecimento_id", estabelecimentoId)
    .eq("status", "chamado")
    .maybeSingle();
  if (error) throw error;
  const chamada = data?.fila_chamadas.find((c) => c.resultado === null);
  const zap = (data?.clientes as unknown as { whatsapp: string } | null)?.whatsapp;
  if (!data || !chamada || !zap) return erro("Esse grupo já mudou.", 409);
  const restanteMs = Date.parse(chamada.prazo_em) - Date.now();
  if (restanteMs <= 0) return erro("O prazo já venceu. Use +tempo ou fale com o cliente.", 409);

  const bar = data.estabelecimentos as unknown as { nome: string; slug: string };
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const link = `${request.headers.get("x-forwarded-proto") ?? "https"}://${host}/e/${bar.slug}/fila/${data.token}`;
  const mensagem = mensagemFila({ nome: data.nome, pessoas: data.pessoas, restaurante: bar.nome, restanteMs, link });
  const registro = await banco.from("fila_avisos").insert({ chamada_id: chamada.id, canal: "whatsapp_manual", status: "aberto" });
  if (registro.error) console.error("fila_avisos:", registro.error.code);
  return NextResponse.json({ resultado: "ok", url: `https://wa.me/${zap}?text=${encodeURIComponent(mensagem)}` }, { headers: { "Cache-Control": "no-store" } });
}

const DO_GRUPO = ["confirmar", "chamar", "chegou", "nao_veio", "descer", "remover", "mais_tempo", "desfazer"];
const erro = (mensagem: string, status: number) => NextResponse.json({ erro: mensagem }, { status });

/** O restaurante vem sempre do login (garçom ou dono), nunca do corpo do pedido. */
async function acesso(request: NextRequest) {
  const ator = await atorDaRequisicao(request.nextUrl);
  if (!ator) return { resposta: erro("Entre de novo.", 401) };
  const config = await configFila(ator.estabelecimentoId);
  if (!config) return { resposta: erro("A fila não está disponível.", 403) };
  return { ator, config };
}

export async function GET(request: NextRequest) {
  const { ator, config, resposta } = await acesso(request);
  if (resposta) return resposta;
  const banco = db();
  const painel = await banco.rpc("fila_painel", { p_estab: ator.estabelecimentoId });
  if (painel.error) throw painel.error;
  let codigo: string | null = null;
  if (config.exigir_codigo) {
    const r = await banco.rpc("fila_codigo_do_dia", { p_estab: ator.estabelecimentoId });
    if (r.error) throw r.error;
    codigo = r.data as string;
  }
  return NextResponse.json({ ...(painel.data as object), codigo, extra_min: config.extra_min, whatsapp: config.canal_whatsapp_manual }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const { ator, config, resposta } = await acesso(request);
  if (resposta) return resposta;
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const acao = String(corpo?.acao ?? "");
  const banco = db();
  const p_estab = ator.estabelecimentoId;

  if (acao === "whatsapp") {
    const id = String(corpo?.id ?? "");
    if (!UUID.test(id) || !config.canal_whatsapp_manual) return erro("Pedido inválido.", 400);
    return abrirWhatsapp(request, p_estab, id);
  }

  if (DO_GRUPO.includes(acao)) {
    const id = String(corpo?.id ?? "");
    if (!UUID.test(id)) return erro("Pedido inválido.", 400);
    const { data, error } = await banco.rpc("fila_acao", { p_estab, p_entrada: id, p_acao: acao, p_por: ator.garcomId ?? "dono" });
    if (error) throw error;
    // O aviso sai depois da resposta: se falhar, a chamada continua valendo.
    if (acao === "chamar" && data === "ok") {
      after(async () => {
        const { data: chamada } = await banco.from("fila_chamadas").select("id").eq("entrada_id", id).is("resultado", null).maybeSingle();
        if (chamada) await avisarCliente(chamada.id);
      });
    }
    return NextResponse.json({ resultado: data }, { status: data === "ok" ? 200 : data === "nao_encontrado" ? 404 : 409 });
  }
  if (acao === "abrir" || acao === "fechar") {
    const { data, error } = await banco.rpc("fila_abrir", { p_estab, p_aberta: acao === "abrir" });
    if (error) throw error;
    return NextResponse.json({ resultado: data });
  }
  if (acao === "encerrar") {
    const { error } = await banco.rpc("fila_encerrar_todos", { p_estab });
    if (error) throw error;
    return NextResponse.json({ resultado: "ok" });
  }
  if (acao === "manual") {
    const lido = lerEntrada(
      { nome: String(corpo?.nome ?? ""), whatsapp: String(corpo?.whatsapp ?? ""), pessoas: String(corpo?.pessoas ?? "") },
      "manual",
    );
    if ("erro" in lido) return erro(lido.erro!, 400);
    const { data, error } = await banco.rpc("fila_entrar", {
      p_estab,
      p_nome: lido.dados.nome,
      p_whatsapp: lido.dados.whatsapp,
      p_pessoas: lido.dados.pessoas,
      p_token: novoToken(),
      p_origem: "manual",
    });
    if (error) {
      console.error("fila_entrar:", error.code);
      return erro("Não deu para cadastrar agora.", 500);
    }
    const situacao = (data as { situacao: string }[])[0].situacao;
    return NextResponse.json({ resultado: situacao }, { status: situacao === "ok" ? 200 : 409 });
  }
  return erro("Pedido inválido.", 400);
}
