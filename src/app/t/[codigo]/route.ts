import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";
import { cookieCliente, cookieToque, hashToken, opcoesCookie } from "@/lib/sessao";
import { lerParametros } from "@/lib/toque";

type Toque = {
  toque_id: string;
  slug: string;
  tipo: "mesa" | "balcao";
  mesa_numero: number | null;
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const leitura = lerParametros(request.nextUrl.searchParams);
  const banco = db();

  // O slug ainda não é conhecido, então o cookie do cliente é procurado depois.
  const { data: tag, error: erroTag } = await banco
    .from("tags")
    .select("tipo, rotulo, estabelecimentos!inner(slug)")
    .eq("codigo_curto", codigo)
    .maybeSingle();
  if (erroTag) throw erroTag;
  const slug = (tag?.estabelecimentos as unknown as { slug: string } | undefined)?.slug;
  // Link antigo de um chaveiro: segue para a rota de carimbo.
  if (slug && tag?.tipo === "carimbo") {
    return new NextResponse(null, { status: 307, headers: { Location: `/c/${slug}/${tag.rotulo}`, "Cache-Control": "no-store" } });
  }
  const token = slug ? request.cookies.get(cookieCliente(slug))?.value : undefined;

  const { data, error } = await banco.rpc("registrar_toque", {
    p_codigo: codigo,
    p_uid: leitura?.uid ?? null,
    p_contador: leitura?.contador ?? null,
    p_token_hash: token ? hashToken(token) : null,
    p_user_agent: request.headers.get("user-agent"),
  });
  if (error) throw error;
  const toque = (data as Toque[])[0];
  if (!toque) return new NextResponse("Tag não encontrada.", { status: 404 });

  // Toque inválido também abre a página: ele só não serve para carimbo.
  const query = toque.tipo === "mesa" ? `mesa=${toque.mesa_numero}` : "local=balcao";
  const resposta = new NextResponse(null, {
    status: 307,
    // Location relativo: funciona atrás de proxy e ao testar pelo IP da rede.
    headers: { Location: `/e/${toque.slug}?${query}`, "Cache-Control": "no-store" },
  });
  resposta.cookies.set(cookieToque(toque.slug), toque.toque_id, opcoesCookie(60 * 60 * 3));
  return resposta;
}

// Sem isto o Next atenderia HEAD com o GET e gastaria o contador.
export function HEAD() {
  return new NextResponse(null, { status: 200 });
}
