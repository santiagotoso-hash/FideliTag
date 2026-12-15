import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { db } from "./supabase";

export type Aviso = { id: string; cliente_nome: string; whatsapp: string | null; premio: string | null; criado_em: string };

/** Quantos avisos este login ainda não viu, e o mais recente. `banco` é o cliente com RLS do próprio login. */
export async function avisosNovos(banco: SupabaseClient, userId: string): Promise<{ total: number; ultimo: Aviso | null }> {
  const { data: visto } = await db().from("avisos_visto").select("visto_em").eq("user_id", userId).maybeSingle();
  const { data, count, error } = await banco
    .from("avisos")
    .select("id, cliente_nome, whatsapp, premio, criado_em", { count: "exact" })
    .gt("criado_em", visto?.visto_em ?? "1970-01-01T00:00:00Z")
    .order("criado_em", { ascending: false })
    .limit(1);
  if (error) throw error;
  return { total: count ?? 0, ultimo: (data?.[0] as Aviso | undefined) ?? null };
}
