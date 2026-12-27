"use client";

import { useEffect, useState } from "react";
import Fidelidade from "./Fidelidade";

type Estado = { status: "pendente" | "aprovado" | "recusado" | "expirado"; carimbos: number; codigo: string | null };
type Props = { pedido: string; nome: string; meta: number; premio: string; inicial: number };

const TITULOS = {
  pendente: "Aguardando o garçom confirmar…",
  aprovado: "Carimbo registrado!",
  recusado: "Carimbo não confirmado",
  expirado: "O pedido expirou",
};

/** Consulta o pedido a cada 2 s até o garçom decidir. */
export default function Espera({ pedido, nome, meta, premio, inicial }: Props) {
  const [estado, setEstado] = useState<Estado>({ status: "pendente", carimbos: inicial, codigo: null });

  useEffect(() => {
    let parar = false;
    let espera: ReturnType<typeof setTimeout>;
    const consultar = async () => {
      try {
        const r = await fetch(`/api/pedidos/${pedido}/estado`, { cache: "no-store" });
        if (r.ok) {
          const novo = (await r.json()) as Estado;
          if (!parar) setEstado(novo);
          if (novo.status !== "pendente") return;
        }
      } catch {
        // sem sinal por um instante: tenta de novo
      }
      if (!parar) espera = setTimeout(consultar, 2000);
    };
    consultar();
    return () => {
      parar = true;
      clearTimeout(espera);
    };
  }, [pedido]);

  return (
    <div role="status">
      <h1 className={estado.status === "aprovado" ? "festa" : undefined}>{TITULOS[estado.status]}</h1>
      {estado.status === "pendente" && (
        <>
          <p className="nomao">{nome}</p>
          <p>Mostre esta tela ao garçom.</p>
          <span className="girando" aria-hidden="true" />
        </>
      )}
      {estado.status === "expirado" && <p>Encoste no chaveiro outra vez.</p>}
      {estado.status === "recusado" && <p>Fale com o garçom se achar que foi engano.</p>}
      <Fidelidade carimbos={estado.carimbos} meta={meta} premio={premio} codigo={estado.codigo} novo={estado.status === "aprovado"} />
    </div>
  );
}
