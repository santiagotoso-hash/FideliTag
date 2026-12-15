"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Folha que sobe de baixo. Fecha no ✕, no fundo ou com Esc. */
export default function Folha({ titulo, aoFechar, metade, children }: { titulo: string; aoFechar: () => void; metade?: boolean; children: ReactNode }) {
  const fechar = useRef<HTMLButtonElement>(null);
  useEffect(() => fechar.current?.focus(), []);

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={titulo} onKeyDown={(e) => e.key === "Escape" && aoFechar()}>
      <div className="shade" onClick={aoFechar} />
      <div className={metade ? "panel metade" : "panel"}>
        <div className="ph">
          <h2>{titulo}</h2>
          <button ref={fechar} className="x" onClick={aoFechar} aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
