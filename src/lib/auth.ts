import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { configAuth } from "./auth-config";

/** Cliente Supabase com a sessão do dono: o RLS vale para tudo que ele ler. */
export async function sessaoDoDono() {
  const jar = await cookies();
  const { url, chave, cookieOptions } = configAuth();
  return createServerClient(url, chave, {
    cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Server Component não grava cookie; o proxy.ts cuida da renovação.
        }
      },
    },
  });
}

/** Usar em toda página, ação e rota do painel. */
export const exigirDono = cache(async () => {
  const banco = await sessaoDoDono();
  const { data } = await banco.auth.getUser();
  if (!data.user) redirect("/painel/entrar");

  // Mesma função que o RLS usa: o bar do dono, ou o que o superadmin está visitando.
  const { data: bar, error } = await banco.rpc("meu_estabelecimento");
  if (error) throw error;
  return { banco, userId: data.user.id, estabelecimentoId: (bar ?? null) as string | null };
});

/** Igual, mas exige que o login esteja ligado a um bar. */
export async function exigirEstabelecimento() {
  const { banco, userId, estabelecimentoId } = await exigirDono();
  if (!estabelecimentoId) redirect("/painel/sem-acesso");
  return { banco, userId, estabelecimentoId };
}
