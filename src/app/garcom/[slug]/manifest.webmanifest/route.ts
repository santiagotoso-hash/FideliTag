import { NextResponse } from "next/server";

// Permite "Adicionar à tela de início" no celular do garçom.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return NextResponse.json(
    {
      name: "Pedidos de carimbo",
      short_name: "Carimbos",
      start_url: `/garcom/${encodeURIComponent(slug)}`,
      display: "standalone",
      background_color: "#f4f1ec",
      theme_color: "#d42a2f",
      icons: [{ src: "/icone.svg", sizes: "any", type: "image/svg+xml" }],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
