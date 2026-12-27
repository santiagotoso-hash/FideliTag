"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cookieGarcom } from "@/lib/ator";
import { confereP, pinValido } from "@/lib/pin";
import { hashToken, novoToken, opcoesCookie } from "@/lib/sessao";
import { db } from "@/lib/supabase";
import type { Retorno } from "@/app/painel/actions";

const TURNO = 60 * 60 * 16;

const tela = (form: FormData, slug: string) => `/${form.get("destino") === "recepcao" ? "recepcao" : "garcom"}/${slug}`;

export async function entrarGarcom(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const slug = String(form.get("slug") ?? "");
  const id = String(form.get("garcom") ?? "");
  const pin = String(form.get("pin") ?? "");
  if (!/^[a-z0-9-]{1,60}$/.test(slug) || !/^[0-9a-f-]{36}$/i.test(id)) return { erro: "Escolha o seu nome." };
  if (!pinValido(pin)) return { erro: "O PIN tem de 4 a 6 números." };

  const banco = db();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const limite = await banco.rpc("consumir_limite", { p_chave: `pin:${hashToken(ip)}`, p_maximo: 30, p_segundos: 600 });
  if (limite.error || !limite.data) return { erro: "Muitas tentativas. Espere alguns minutos." };

  const garcom = await banco
    .from("garcons")
    .select("pin_hash, estabelecimentos!inner(slug)")
    .eq("id", id)
    .eq("estabelecimentos.slug", slug)
    .maybeSingle();
  if (garcom.error || !garcom.data) return { erro: "Escolha o seu nome." };

  // A tentativa conta antes da conferência, para valer também com pedidos simultâneos.
  const pode = await banco.rpc("tentar_pin", { p_garcom: id });
  if (pode.error || !pode.data) return { erro: "PIN bloqueado por tentativas erradas. Espere 15 minutos ou peça um novo ao dono." };
  if (!confereP(pin, garcom.data.pin_hash)) return { erro: "PIN incorreto." };

  const token = novoToken();
  const [, sessao] = await Promise.all([
    banco.from("garcons").update({ erros_pin: 0, bloqueado_ate: null }).eq("id", id),
    banco.from("garcom_sessoes").insert({ token_hash: hashToken(token), garcom_id: id, expira_em: new Date(Date.now() + TURNO * 1000).toISOString() }),
  ]);
  if (sessao.error) return { erro: "Não deu para entrar agora." };
  (await cookies()).set(cookieGarcom(slug), token, opcoesCookie(TURNO));
  redirect(tela(form, slug));
}

export async function sairGarcom(form: FormData): Promise<void> {
  const slug = String(form.get("slug") ?? "");
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return;
  const jar = await cookies();
  const token = jar.get(cookieGarcom(slug))?.value;
  if (token) await db().from("garcom_sessoes").delete().eq("token_hash", hashToken(token));
  jar.delete(cookieGarcom(slug));
  redirect(tela(form, slug));
}
