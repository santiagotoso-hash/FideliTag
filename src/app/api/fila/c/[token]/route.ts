import { NextResponse, type NextRequest } from "next/server";
import { estadoDaFila, TOKEN } from "@/lib/fila-servidor";
import { db } from "@/lib/supabase";

type Props = { params: Promise<{ token: string }> };
const SEM_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(_request: NextRequest, { params }: Props) {
  const estado = await estadoDaFila((await params).token);
  return estado ? NextResponse.json(estado, SEM_CACHE) : NextResponse.json({ erro: "Fila indisponível." }, { status: 404 });
}

export async function POST(request: NextRequest, { params }: Props) {
  const { token } = await params;
  const corpo = await request.json().catch(() => null);
  const acao = corpo?.acao;
  if (!TOKEN.test(token) || !["visto", "vindo", "desistir"].includes(acao)) return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  const { data, error } = await db().rpc("fila_cliente", { p_token: token, p_acao: acao });
  if (error) throw error;
  if (data === "ok" && acao !== "desistir") {
    const estado = await estadoDaFila(token);
    if (estado?.chamada) {
      await db().from("fila_avisos").update({ status: "visto" }).eq("chamada_id", estado.chamada.id).eq("canal", "app");
    }
  }
  const status = data === "ok" ? 200 : data === "nao_encontrado" || data === "desligado" ? 404 : 409;
  return NextResponse.json({ resultado: data }, { status });
}
