// Regras das imagens, sem dependências.

export const MAX_BYTES = 2 * 1024 * 1024;
export type TipoImagem = "logo" | "foto";

/** Decide o formato pelo conteúdo do arquivo, não pelo nome nem pelo que o navegador diz. */
export function formatoDaImagem(b: Uint8Array): "png" | "jpeg" | "webp" | null {
  const comeca = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  if (comeca(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (comeca(0xff, 0xd8, 0xff)) return "jpeg";
  if (comeca(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

export function urlImagem(caminho: string | null): string | null {
  if (!caminho) return null;
  // Banco local: o celular não alcança "127.0.0.1", então a imagem passa pelo próprio site (ver app/storage).
  const base = process.env.SUPABASE_URL ?? "";
  const local = /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base);
  return `${local ? "" : base}/storage/v1/object/public/imagens/${caminho}`;
}
