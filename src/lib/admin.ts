import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sessaoDoDono } from "./auth";
import { db } from "./supabase";

/** Usar em toda página e ação do /admin. Confere no servidor, a cada chamada. */
export const exigirSuperadmin = cache(async () => {
  const banco = await sessaoDoDono();
  // getUser valida o token no Supabase (getSession só leria o cookie).
  const { data } = await banco.auth.getUser();
  if (!data.user) redirect("/admin/entrar");

  const { data: linha, error } = await db().from("superadmins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (error) throw error;
  if (!linha) redirect("/admin/entrar");
  return { userId: data.user.id, email: data.user.email ?? "" };
});

/** E-mails dos logins (o Auth guarda o e-mail; as tabelas guardam só o id). */
export async function emailsDe(ids: string[]): Promise<Map<string, { email: string; ultimoAcesso: string | null }>> {
  const pares = await Promise.all(
    ids.map(async (id) => {
      const { data } = await db().auth.admin.getUserById(id);
      return [id, { email: data.user?.email ?? "(sem e-mail)", ultimoAcesso: data.user?.last_sign_in_at ?? null }] as const;
    }),
  );
  return new Map(pares);
}
