import { NextResponse, type NextRequest } from "next/server";
import { abertoAgora } from "@/lib/horario";
import { clienteDoAparelho } from "@/lib/dados";
import { buscarChaveiro, dentroDoLimite, pedirCarimbo } from "@/lib/pedido";
import { cookieCliente } from "@/lib/sessao";

// Location relativo: funciona atrás de proxy e ao testar pelo IP da rede.
const ir = (caminho: string) => new NextResponse(null, { status: 307, headers: { Location: caminho, "Cache-Control": "no-store" } });

// Chaveiro do garçom (link fixo). Só cria um pedido; quem carimba é o garçom.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string; codigo: string }> }) {
  const { slug, codigo } = await params;
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return new NextResponse("Chaveiro desativado.", { status: 404 });

  const token = request.cookies.get(cookieCliente(slug))?.value;
  if (!(await dentroDoLimite(token))) return new NextResponse("Muitas tentativas. Espere um minuto.", { status: 429 });

  const chaveiro = await buscarChaveiro(slug, codigo);
  if (!chaveiro) return ir(`/${slug}/carimbo/desativado`);
  if (!abertoAgora(chaveiro.horarios, chaveiro.fuso)) return ir(`/${slug}/carimbo/fechado`);

  const cliente = await clienteDoAparelho(chaveiro.estabelecimentoId, token);
  // Sem cadastro: cadastra e a ação já cria o pedido.
  if (!cliente) return ir(`/e/${slug}?c=${encodeURIComponent(codigo.toUpperCase())}`);

  return ir(await pedirCarimbo(chaveiro, cliente.id, "chaveiro"));
}

// Sem isto o Next atenderia HEAD com o GET e criaria um pedido.
export function HEAD() {
  return new NextResponse(null, { status: 200 });
}
