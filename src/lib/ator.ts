import "server-only";
import { cookies } from "next/headers";
import { sessaoDoDono } from "./auth";
import { hashToken } from "./sessao";
import { db } from "./supabase";

export const cookieGarcom = (slug: string) => `nfc_garcom_${slug}`;

/** Quem está agindo: um garçom (garcomId) ou o dono (garcomId nulo). */
export type Ator = { estabelecimentoId: string; garcomId: string | null; nome: string };

export async function garcomLogado(slug: string): Promise<Ator | null> {
  const token = (await cookies()).get(cookieGarcom(slug))?.value;
  if (!token) return null;
  const { data, error } = await db()
    .from("garcom_sessoes")
    .select("garcons!inner(id, nome, ativo, estabelecimento_id, estabelecimentos!inner(slug))")
    .eq("token_hash", hashToken(token))
    .gt("expira_em", new Date().toISOString())
    .eq("garcons.ativo", true)
    .eq("garcons.estabelecimentos.slug", slug)
    .maybeSingle();
  if (error) throw error;
  const g = data?.garcons as unknown as { id: string; nome: string; estabelecimento_id: string } | undefined;
  return g ? { estabelecimentoId: g.estabelecimento_id, garcomId: g.id, nome: g.nome } : null;
}

export async function donoLogado(slug: string): Promise<Ator | null> {
  const banco = await sessaoDoDono();
  const { data: sessao } = await banco.auth.getUser();
  if (!sessao.user) return null;
  // RLS: só devolve o bar do próprio dono.
  const { data, error } = await banco.from("estabelecimentos").select("id").eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data ? { estabelecimentoId: data.id, garcomId: null, nome: "dono" } : null;
}

/** ?como=dono nas telas do painel; nas do garçom, vale o login por PIN. */
export async function atorDaRequisicao(url: URL): Promise<Ator | null> {
  const slug = url.searchParams.get("slug") ?? "";
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  return url.searchParams.get("como") === "dono" ? donoLogado(slug) : garcomLogado(slug);
}
