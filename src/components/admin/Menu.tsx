"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sairDoAdmin } from "@/app/admin/actions";

const ITENS = [
  ["/admin", "Restaurantes"],
  ["/admin/novo", "Novo restaurante"],
  ["/admin/administradores", "Administradores"],
  ["/admin/conta", "Minha senha"],
];

export default function Menu({ email }: { email: string }) {
  const atual = usePathname();
  return (
    <header className="barra">
      <div className="topo">
        <h1>LitoCode · Admin</h1>
        <span className="quem-admin">{email}</span>
        <form action={sairDoAdmin}>
          <button>Sair</button>
        </form>
      </div>
      <nav className="abas" aria-label="Admin">
        {ITENS.map(([href, texto]) => (
          <Link key={href} href={href} aria-current={atual === href || (href === "/admin" && atual.startsWith("/admin/r/")) ? "page" : undefined}>
            {texto}
          </Link>
        ))}
      </nav>
    </header>
  );
}
