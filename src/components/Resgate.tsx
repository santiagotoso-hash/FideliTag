"use client";

import { useState } from "react";

type Premio = { id: string; nome: string; final: string; codigo: string };

export default function Resgate({ slug, como, premio }: { slug: string; como: "garcom" | "dono"; premio: string }) {
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState<Premio[] | null>(null);
  const [aviso, setAviso] = useState("");
  const consulta = `slug=${slug}&como=${como}`;

  const procurar = async () => {
    setAviso("");
    const r = await fetch(`/api/resgates?${consulta}&q=${encodeURIComponent(busca)}`, { cache: "no-store" });
    const corpo = await r.json();
    if (!r.ok) return setAviso(corpo.erro);
    setLista(corpo.premios);
  };

  const resgatar = async (p: Premio) => {
    if (!confirm(`Entregar "${premio}" para ${p.nome}?`)) return;
    const r = await fetch(`/api/resgates?${consulta}`, { method: "POST", body: JSON.stringify({ clienteId: p.id }) });
    const corpo = await r.json();
    setAviso(r.ok ? `Prêmio de ${p.nome} resgatado. O cartão voltou a zero.` : corpo.erro);
    setLista((l) => l?.filter((x) => x.id !== p.id) ?? null);
  };

  return (
    <div className="caixa resgate">
      <form
        className="linha"
        onSubmit={(e) => {
          e.preventDefault();
          procurar();
        }}
      >
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Código de 4 dígitos, nome ou WhatsApp" aria-label="Buscar prêmio" />
        <button className="acao">Buscar</button>
      </form>
      <p className="certo" role="status">
        {aviso}
      </p>
      {lista?.length === 0 && <p className="suave">Nenhum cartão completo com essa busca.</p>}
      <ul className="lista">
        {lista?.map((p) => (
          <li key={p.id}>
            <span>
              <b>{p.nome}</b> · final {p.final} · código <b>{p.codigo}</b>
            </span>
            <button type="button" className="acao principal" onClick={() => resgatar(p)}>
              Resgatar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
