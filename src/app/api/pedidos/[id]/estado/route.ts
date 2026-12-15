import { NextResponse, type NextRequest } from "next/server";
import { clienteDoAparelho } from "@/lib/dados";
import { cookieCliente } from "@/lib/sessao";
import { db } from "@/lib/supabase";

/** Consultado pelo celular do cliente. Só responde ao aparelho que fez o pedido. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const banco = db();
  const pedido = await banco
    .from("pedidos_carimbo")
    .select("status, expira_em, cliente_id, estabelecimento_id, estabelecimentos!inner(slug)")
    .eq("id", id)
    .maybeSingle();
  if (pedido.error) throw pedido.error;
  const nada = NextResponse.json({ erro: "Pedido não encontrado." }, { status: 404 });
  if (!pedido.data) return nada;

  const { slug } = pedido.data.estabelecimentos as unknown as { slug: string };
  const cliente = await clienteDoAparelho(pedido.data.estabelecimento_id, request.cookies.get(cookieCliente(slug))?.value);
  if (!cliente || cliente.id !== pedido.data.cliente_id) return nada;

  const [carimbos, codigo] = await Promise.all([
    banco.rpc("carimbos_no_cartao", { p_cliente: cliente.id }),
    banco.rpc("codigo_do_premio", { p_cliente: cliente.id }),
  ]);
  if (carimbos.error) throw carimbos.error;
  if (codigo.error) throw codigo.error;

  const vencido = pedido.data.status === "pendente" && new Date(pedido.data.expira_em) <= new Date();
  return NextResponse.json(
    { status: vencido ? "expirado" : pedido.data.status, carimbos: carimbos.data, codigo: codigo.data },
    { headers: { "Cache-Control": "no-store" } },
  );
}
