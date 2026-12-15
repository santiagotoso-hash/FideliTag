// Leitura dos parâmetros que a NTAG213 espelha no link da tag.
// Aceita ?u=<UID>&c=<contador> e ?m=<UID>x<contador> (formato do espelhamento
// combinado do chip, em um bloco só). UID: 14 hex. Contador: 6 hex.

export type Leitura = { uid: string; contador: number };

export function lerParametros(params: URLSearchParams): Leitura | null {
  const m = params.get("m");
  const [uid, contador] = m !== null ? m.split(/x/i) : [params.get("u"), params.get("c")];
  if (!uid || !contador) return null;
  if (!/^[0-9a-f]{14}$/i.test(uid) || !/^[0-9a-f]{6}$/i.test(contador)) return null;
  return { uid: uid.toUpperCase(), contador: parseInt(contador, 16) };
}
