"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sairDoPainel } from "@/app/painel/actions";

const ITENS = [
  ["/painel", "Visão geral"],
  ["/painel/clientes", "Clientes"],
  ["/painel/carimbos", "Carimbos"],
  ["/painel/avisos", "Avisos"],
  ["/painel/equipe", "Equipe"],
  ["/painel/qrcodes", "QR codes"],
  ["/painel/cardapio", "Cardápio e fidelidade"],
  ["/painel/whatsapp", "WhatsApp"],
  ["/painel/ajustes", "Ajustes"],
];

export default function Menu({ nome, slug }: { nome: string; slug: string }) {
  const atual = usePathname();
  return (
    <header className="barra">
      <div className="topo">
        <h1>{nome}</h1>
        <a href={`/e/${slug}`} target="_blank">
          Ver página
        </a>
        <form action={sairDoPainel}>
          <button>Sair</button>
        </form>
      </div>
      <nav className="abas" aria-label="Painel">
        {ITENS.map(([href, texto]) => (
          <Link key={href} href={href} aria-current={atual === href ? "page" : undefined}>
            {texto}
          </Link>
        ))}
      </nav>
    </header>
  );
}
