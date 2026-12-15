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

  const { data: vinculo, error } = await banco.from("donos").select("estabelecimento_id").maybeSingle();
  if (error) throw error;
  return { banco, estabelecimentoId: (vinculo?.estabelecimento_id ?? null) as string | null };
});

/** Igual, mas exige que o login esteja ligado a um bar. */
export async function exigirEstabelecimento() {
  const { banco, estabelecimentoId } = await exigirDono();
  if (!estabelecimentoId) redirect("/painel/sem-acesso");
  return { banco, estabelecimentoId };
}
