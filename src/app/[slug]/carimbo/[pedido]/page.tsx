import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import Espera from "@/components/Espera";
import Fidelidade from "@/components/Fidelidade";
import { buscarCliente, buscarEstabelecimento, clienteDoAparelho } from "@/lib/dados";
import { urlImagem } from "@/lib/imagem";
import { cookieCliente } from "@/lib/sessao";
import { db } from "@/lib/supabase";

export const metadata: Metadata = { title: "Carimbo" };

const AVISOS: Record<string, { titulo: string; texto: string }> = {
  desativado: { titulo: "Chaveiro desativado", texto: "Chame o garçom para usar outro chaveiro." },
  fechado: { titulo: "Fora do horário", texto: "O carimbo só vale no horário de funcionamento da casa." },
  hoje: { titulo: "Você já carimbou hoje", texto: "Vale um carimbo por dia. Até a próxima visita!" },
  completo: { titulo: "Cartão completo!", texto: "Resgate o seu prêmio com o garçom antes de ganhar novos carimbos." },
};

export default async function TelaDoCarimbo({ params }: { params: Promise<{ slug: string; pedido: string }> }) {
  const { slug, pedido } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar) notFound();

  const token = (await cookies()).get(cookieCliente(slug))?.value;
  const cartao = await buscarCliente(bar.id, token);
  const logo = urlImagem(bar.logo_path);
  // A marca da casa no topo: o cliente sabe onde está e o garçom confere a tela.
  const marca = logo ? <img className="logo" src={logo} alt={bar.nome} /> : <p className="casa">{bar.nome}</p>;
  const voltar = (
    <p>
      <Link href={`/e/${slug}`}>Voltar para a página da casa</Link>
    </p>
  );

  const aviso = AVISOS[pedido];
  if (aviso) {
    return (
      <main className="texto carimbo">
        {marca}
        <h1>{aviso.titulo}</h1>
        <p>{aviso.texto}</p>
        {cartao && pedido !== "desativado" && (
          <Fidelidade carimbos={cartao.carimbos} meta={bar.meta_fidelidade} premio={bar.premio} codigo={cartao.codigoPremio} />
        )}
        {voltar}
      </main>
    );
  }

  // O pedido só é mostrado no aparelho de quem pediu.
  const cliente = await clienteDoAparelho(bar.id, token);
  const dono = cliente
    ? await db().from("pedidos_carimbo").select("id").eq("id", pedido).eq("cliente_id", cliente.id).maybeSingle()
    : null;
  if (!cliente || !cartao || !dono?.data) {
    return (
      <main className="texto carimbo">
        {marca}
        <h1>Pedido não encontrado</h1>
        <p>Encoste o celular no chaveiro do garçom outra vez.</p>
        {voltar}
      </main>
    );
  }

  return (
    <main className="texto carimbo">
      {marca}
      <Espera pedido={pedido} nome={cartao.nome} meta={bar.meta_fidelidade} premio={bar.premio} inicial={cartao.carimbos} />
      {voltar}
    </main>
  );
}
