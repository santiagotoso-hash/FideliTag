// QR codes para os clientes: página do restaurante, balcão e mesas. Sem dependências, para poder ser testado.
export type ItemQr = { id: string; titulo: string; legenda: string; link: string };
type TagQr = { tipo: string; mesa_numero: number | null; codigo_curto: string };

/** O QR da mesa/balcão abre a página e conta como toque, mas não vale carimbo (ver README). */
export function itensDeQr(origem: string, slug: string, nome: string, tags: TagQr[]): ItemQr[] {
  const mesas = tags
    .filter((t) => t.tipo === "mesa")
    .sort((a, b) => (a.mesa_numero ?? 0) - (b.mesa_numero ?? 0))
    .map((t) => ({ id: t.codigo_curto, titulo: `Mesa ${t.mesa_numero}`, legenda: `Mesa ${t.mesa_numero}`, link: `${origem}/t/${t.codigo_curto}` }));
  const balcao = tags
    .filter((t) => t.tipo === "balcao")
    .map((t) => ({ id: t.codigo_curto, titulo: "Balcão", legenda: "Balcão", link: `${origem}/t/${t.codigo_curto}` }));
  return [{ id: "pagina", titulo: "Página do restaurante", legenda: nome, link: `${origem}/e/${slug}` }, ...balcao, ...mesas];
}

/** "Mesa 7" -> "mesa-7" (nome de arquivo seguro). */
export const nomeDeArquivo = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "qr";
