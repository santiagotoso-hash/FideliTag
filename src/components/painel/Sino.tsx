"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Estado = { total: number; ultimo: { cliente_nome: string; premio: string | null } | null };

/** Faixa que avisa, sem recarregar a página, quando um cliente completa a cartela. */
export default function Sino({ inicial }: { inicial: Estado }) {
  const [estado, setEstado] = useState(inicial);
  const caminho = usePathname();

  useEffect(() => setEstado(inicial), [inicial]);
  useEffect(() => {
    const buscar = async () => {
      try {
        const r = await fetch("/api/avisos", { cache: "no-store" });
        if (r.ok) setEstado(await r.json());
      } catch {
        // sem rede: tenta de novo na próxima
      }
    };
    const t = setInterval(() => document.visibilityState === "visible" && buscar(), 20000);
    return () => clearInterval(t);
  }, []);

  if (estado.total === 0 || caminho === "/painel/avisos") return null;
  return (
    <Link className="aviso-novo" href="/painel/avisos" role="status">
      <span aria-hidden="true">🎁</span>
      <span>
        <b>{estado.ultimo?.cliente_nome}</b> completou a cartela{estado.total > 1 ? ` (e mais ${estado.total - 1})` : ""}. Ver avisos
      </span>
    </Link>
  );
}
