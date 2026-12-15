import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { enviarAniversarios } from "@/lib/whatsapp-envios";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Chamada uma vez por dia pelo agendador da Vercel (vercel.json). Só aceita o segredo CRON_SECRET. */
export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET ?? "";
  const recebido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${segredo}`;
  const confere = segredo.length >= 16 && recebido.length === esperado.length && timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado));
  if (!confere) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  const resultado = await enviarAniversarios();
  return NextResponse.json(resultado);
}
