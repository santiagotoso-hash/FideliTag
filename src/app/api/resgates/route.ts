import { NextResponse, type NextRequest } from "next/server";
import { atorDaRequisicao } from "@/lib/ator";
import { db } from "@/lib/supabase";

const semAcesso = () => NextResponse.json({ erro: "Entre de novo." }, { status: 401 });

/** Busca prêmios a resgatar por código de 4 dígitos, nome ou final do WhatsApp. */
export async function GET(request: NextRequest) {
  const ator = await atorDaRequisicao(request.nextUrl);
  if (!ator) return semAcesso();
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ premios: [] });

  // Só quem tem código (cartão completo) aparece: o garçom não navega pela lista de clientes.
  let consulta = db()
    .from("clientes")
    .select("id, nome, whatsapp, codigo_premio")
    .eq("estabelecimento_id", ator.estabelecimentoId)
    .not("codigo_premio", "is", null)
    .order("nome")
    .limit(10);
  const digitos = q.replace(/\D/g, "");
  if (/^\d{4}$/.test(q)) consulta = consulta.or(`codigo_premio.eq.${q},whatsapp.like.%${q}`);
  else if (/^[\d\s()+-]+$/.test(q) && digitos) consulta = consulta.like("whatsapp", `%${digitos}%`);
  else consulta = consulta.ilike("nome", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error } = await consulta;
  if (error) throw error;

  return NextResponse.json(
    { premios: data.map((c) => ({ id: c.id, nome: c.nome, final: c.whatsapp.slice(-4), codigo: c.codigo_premio })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const ator = await atorDaRequisicao(request.nextUrl);
  if (!ator) return semAcesso();
  const { clienteId } = (await request.json().catch(() => ({}))) as { clienteId?: string };
  if (!clienteId || !/^[0-9a-f-]{36}$/i.test(clienteId)) return NextResponse.json({ erro: "Cliente inválido." }, { status: 400 });

  const { data, error } = await db().rpc("resgatar_premio", {
    p_estab: ator.estabelecimentoId,
    p_cliente: clienteId,
    p_por: ator.garcomId ?? "dono",
  });
  if (error) throw error;
  return data
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ erro: "Esse cartão não está completo." }, { status: 409 });
}
