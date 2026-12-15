import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import { atorDaRequisicao } from "./ator";
import { db } from "./supabase";
import { avisarPremio } from "./whatsapp-envios";

const STATUS: Record<string, number> = { aprovado: 200, recusado: 200, nao_encontrado: 404, ja_decidido: 409, expirado: 410, ja_carimbado: 409 };

export async function decidir(request: NextRequest, id: string, aprovar: boolean) {
  const ator = await atorDaRequisicao(request.nextUrl);
  if (!ator) return NextResponse.json({ erro: "Entre de novo." }, { status: 401 });
  const { data, error } = await db().rpc("decidir_pedido", {
    p_id: id,
    p_estab: ator.estabelecimentoId,
    p_garcom: ator.garcomId,
    p_aprovar: aprovar,
  });
  if (error) throw error;
  if (data === "aprovado") {
    after(async () => {
      const { data: pedido } = await db().from("pedidos_carimbo").select("cliente_id").eq("id", id).maybeSingle();
      if (pedido) await avisarPremio(pedido.cliente_id);
    });
  }
  return NextResponse.json({ resultado: data }, { status: STATUS[data as string] ?? 400 });
}
