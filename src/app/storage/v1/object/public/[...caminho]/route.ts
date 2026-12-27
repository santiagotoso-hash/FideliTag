// Só para o banco local: o celular não alcança "127.0.0.1", então o site busca a imagem e entrega.
// Os cookies do navegador não são repassados (o Supabase recusa cabeçalhos grandes). Em produção responde 404.
export async function GET(_request: Request, { params }: { params: Promise<{ caminho: string[] }> }) {
  const base = process.env.SUPABASE_URL ?? "";
  const { caminho } = await params;
  const local = /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base);
  if (!local || caminho.some((parte) => !/^[\w-][\w.-]*$/.test(parte))) return new Response(null, { status: 404 });
  const r = await fetch(`${base}/storage/v1/object/public/${caminho.join("/")}`, { cache: "no-store" });
  return new Response(r.body, { status: r.status, headers: { "Content-Type": r.headers.get("content-type") ?? "application/octet-stream" } });
}
