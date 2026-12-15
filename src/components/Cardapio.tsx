"use client";

import { useState } from "react";
import type { Categoria } from "@/lib/tipos";

const brl = (v: number) => "R$ " + v.toFixed(2).replace(".", ",");

export default function Cardapio({ categorias }: { categorias: Categoria[] }) {
  const [atual, setAtual] = useState(0);
  if (!categorias.length) return <p className="note">Cardápio em breve.</p>;

  return (
    <>
      <div className="tabs" role="tablist">
        {categorias.map((c, i) => (
          <button key={i} className="tab" role="tab" aria-selected={i === atual} onClick={() => setAtual(i)}>
            {c.cat}
          </button>
        ))}
      </div>
      {categorias[atual].itens.map(([nome, descricao, preco], i) => (
        <div className="item" key={i}>
          <div>
            <b>{nome}</b>
            <small>{descricao}</small>
          </div>
          <span className="pr">{brl(preco)}</span>
        </div>
      ))}
    </>
  );
}
