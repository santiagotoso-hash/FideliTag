import { NextResponse, type NextRequest } from "next/server";
import { atorDaRequisicao } from "@/lib/ator";
import { db } from "@/lib/supabase";

/** Pedidos pendentes: o garçom vê os dos chaveiros dele; o dono, todos. */
export async function GET(request: NextRequest) {
  const ator = await atorDaRequisicao(request.nextUrl);
  if (!ator) return NextResponse.json({ erro: "Entre de novo." }, { status: 401 });

  const banco = db();
  const expirar = await banco.rpc("expirar_pedidos", { p_estab: ator.estabelecimentoId });
  if (expirar.error) throw expirar.error;

  let consulta = banco
    .from("pedidos_carimbo")
    .select("id, mesa_numero, origem, criado_em, expira_em, cliente_id, clientes!inner(nome, whatsapp), tags!inner(rotulo, garcom_id)")
    .eq("estabelecimento_id", ator.estabelecimentoId)
    .eq("status", "pendente")
    .order("criado_em", { ascending: false });
  if (ator.garcomId) consulta = consulta.eq("tags.garcom_id", ator.garcomId);
  const { data, error } = await consulta;
  if (error) throw error;

  const pedidos = await Promise.all(
    data.map(async (p) => {
      const cliente = p.clientes as unknown as { nome: string; whatsapp: string };
      const cartao = await banco.rpc("carimbos_no_cartao", { p_cliente: p.cliente_id });
      if (cartao.error) throw cartao.error;
      return {
        id: p.id,
        nome: cliente.nome,
        final: cliente.whatsapp.slice(-4),
        mesa: p.mesa_numero,
        chaveiro: (p.tags as unknown as { rotulo: string }).rotulo,
        semNfc: p.origem === "pin",
        carimbos: cartao.data as number,
        expiraEm: p.expira_em,
      };
    }),
  );
  return NextResponse.json({ pedidos }, { headers: { "Cache-Control": "no-store" } });
}
