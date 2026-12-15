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
      <h1>LitoCode · Admin</h1>
      {ITENS.map(([href, texto]) => (
        <Link key={href} href={href} aria-current={atual === href || (href === "/admin" && atual.startsWith("/admin/r/")) ? "page" : undefined}>
          {texto}
        </Link>
      ))}
      <span className="suave quem-admin">{email}</span>
      <form action={sairDoAdmin}>
        <button>Sair</button>
      </form>
    </header>
  );
}
