// Regras do painel de superadmin, sem dependências de servidor, para poderem ser testadas.
import { randomBytes } from "node:crypto";

/** "Boteco do Zé & Cia" -> "boteco-do-ze-cia" (o formato que o banco aceita). */
export function gerarSlug(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
}

export const slugValido = (slug: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length >= 2 && slug.length <= 50;

export const emailValido = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Senha provisória: 16 caracteres, mostrada uma única vez. */
export const gerarSenha = () => randomBytes(12).toString("base64url");

/** UID da NTAG: 14 hexadecimais em maiúsculas; aceita com ":" ou espaços. Vazio = sem UID. */
export function lerUid(texto: string): string | null | undefined {
  const limpo = texto.replace(/[\s:]/g, "").toUpperCase();
  if (!limpo) return null;
  return /^[0-9A-F]{14}$/.test(limpo) ? limpo : undefined;
}

/** Link que vai gravado na tag (a NTAG213 espelha UID e contador no lugar dos zeros). */
export const linkParaGravar = (origem: string, codigo: string) => `${origem}/t/${codigo}?m=00000000000000x000000`;

export type DadosNovoRestaurante = { nome: string; slug: string; email: string; mesas: number; balcao: boolean };

export function lerNovoRestaurante(campos: Record<string, string>): { dados: DadosNovoRestaurante } | { erro: string } {
  const v = (k: string) => (campos[k] ?? "").trim();
  const nome = v("nome");
  if (nome.length < 2 || nome.length > 80) return { erro: "O nome precisa ter de 2 a 80 letras." };
  const slug = v("slug") || gerarSlug(nome);
  if (!slugValido(slug)) return { erro: "O endereço usa só letras minúsculas, números e hífen (ex.: boteco-do-ze)." };
  const email = v("email").toLowerCase();
  if (!emailValido(email)) return { erro: "Confira o e-mail do dono." };
  const mesas = v("mesas") === "" ? 0 : Number(v("mesas"));
  if (!Number.isInteger(mesas) || mesas < 0 || mesas > 200) return { erro: "O número de mesas vai de 0 a 200." };
  return { dados: { nome, slug, email, mesas, balcao: campos.balcao === "on" } };
}
