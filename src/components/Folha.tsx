"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Folha que sobe de baixo. Fecha no ✕, no fundo ou com Esc. */
export default function Folha({ titulo, aoFechar, metade, children }: { titulo: string; aoFechar: () => void; metade?: boolean; children: ReactNode }) {
  const fechar = useRef<HTMLButtonElement>(null);
  useEffect(() => fechar.current?.focus(), []);

  // Sai pelo mesmo caminho por onde entrou: só desmonta depois da descida.
  const [saindo, setSaindo] = useState(false);
  const depois = useRef(aoFechar);
  depois.current = aoFechar;
  useEffect(() => {
    if (!saindo) return;
    const fim = setTimeout(() => depois.current(), 200);
    return () => clearTimeout(fim);
  }, [saindo]);
  const sair = () => setSaindo(true);

  return (
    <div className={saindo ? "sheet saindo" : "sheet"} role="dialog" aria-modal="true" aria-label={titulo} onKeyDown={(e) => e.key === "Escape" && sair()}>
      <div className="shade" onClick={sair} />
      <div className={metade ? "panel metade" : "panel"}>
        <div className="ph">
          <h2>{titulo}</h2>
          <button ref={fechar} className="x" onClick={sair} aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
