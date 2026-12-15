"use client";

import Link from "next/link";
import { useState } from "react";
import { criarRestaurante } from "@/app/admin/actions";
import { gerarSlug } from "@/lib/admin-regras";
import { CredencialCaixa, Mensagem, useAcao } from "./Uso";

export default function NovoRestaurante() {
  const { retorno, aoEnviar, enviando } = useAcao(criarRestaurante, null);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [slugMexido, setSlugMexido] = useState(false);

  return (
    <>
      <h2>Novo restaurante</h2>
      <form className="caixa campos" onSubmit={aoEnviar}>
        <label>
          Nome do restaurante
          <input
            name="nome"
            maxLength={80}
            required
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              if (!slugMexido) setSlug(gerarSlug(e.target.value));
            }}
          />
        </label>
        <label>
          Endereço da página
          <input
            name="slug"
            maxLength={50}
            required
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugMexido(true);
            }}
          />
          <span className="suave">/e/{slug || "…"} (não dá para mudar depois)</span>
        </label>
        <label>
          E-mail do dono (login do painel)
          <input name="email" type="email" autoComplete="off" required />
        </label>
        <label>
          Quantas mesas?
          <input name="mesas" type="number" min={0} max={200} defaultValue={0} />
        </label>
        <label className="marcar">
          <input name="balcao" type="checkbox" defaultChecked /> Criar a tag do balcão
        </label>
        <div className="linha">
          <button className="acao principal" disabled={enviando}>
            {enviando ? "Criando…" : "Criar restaurante"}
          </button>
          {retorno?.erro && <Mensagem retorno={retorno} enviando={enviando} />}
        </div>
      </form>

      {!enviando && retorno?.senha && (
        <>
          <CredencialCaixa c={retorno} />
          <p>
            <Link className="acao" href={`/admin/r/${retorno.slug}`}>
              Abrir o restaurante
            </Link>
          </p>
        </>
      )}
    </>
  );
}
