import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configAuth } from "@/lib/auth-config";

// Renova a sessão do dono (Server Components não conseguem gravar cookies).
export async function proxy(request: NextRequest) {
  let resposta = NextResponse.next({ request });
  const { url, chave, cookieOptions } = configAuth();
  const banco = createServerClient(url, chave, {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista, headers) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => resposta.headers.set(k, v));
      },
    },
  });
  await banco.auth.getUser();
  return resposta;
}

export const config = { matcher: ["/painel/:path*", "/admin/:path*", "/api/pedidos/:path*", "/api/resgates", "/api/avisos", "/api/fila/painel"] };
