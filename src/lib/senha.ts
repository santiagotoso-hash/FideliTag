export const MINIMO = 8;

export function problemaNaSenha(nova: string, repetida: string): string | null {
  if (nova.length < MINIMO) return `A senha precisa de pelo menos ${MINIMO} caracteres.`;
  if (new TextEncoder().encode(nova).length > 72) return "A senha é longa demais.";
  if (nova !== repetida) return "As duas senhas não são iguais.";
  return null;
}
