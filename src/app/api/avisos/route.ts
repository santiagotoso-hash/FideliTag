import { NextResponse } from "next/server";
import { sessaoDoDono } from "@/lib/auth";
import { avisosNovos } from "@/lib/avisos-painel";

export const dynamic = "force-dynamic";

/** Consultado de tempos em tempos pelo painel aberto, para mostrar aviso novo sem precisar recarregar. */
export async function GET() {
  const banco = await sessaoDoDono();
  const { data } = await banco.auth.getUser();
  if (!data.user) return NextResponse.json({ erro: "Entre de novo." }, { status: 401 });
  const { data: bar } = await banco.rpc("meu_estabelecimento");
  if (!bar) return NextResponse.json({ erro: "Sem acesso." }, { status: 403 });
  return NextResponse.json(await avisosNovos(banco, data.user.id), { headers: { "Cache-Control": "no-store" } });
}
