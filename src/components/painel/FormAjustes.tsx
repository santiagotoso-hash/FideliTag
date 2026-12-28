"use client";

import { startTransition, useActionState, useState } from "react";
import { salvarAjustes } from "@/app/painel/actions";
import type { CardapioEditado } from "@/lib/painel";
import type { Estabelecimento } from "@/lib/tipos";

const preco = (v: number) => v.toFixed(2).replace(".", ",");

type Props = { parte: "dados" | "cardapio"; atual: Omit<Estabelecimento, "id" | "slug"> };

/** Cada aba mostra e envia só a sua parte; o servidor mantém o resto. */
export default function FormAjustes({ parte, atual }: Props) {
  const [retorno, enviar, enviando] = useActionState(salvarAjustes, null);
  const [campos, setCampos] = useState({
    nome: atual.nome,
    slogan: atual.slogan,
    instagram: atual.instagram ?? "",
    // Sem o 55, como o dono costuma digitar.
    whatsapp: atual.whatsapp?.replace(/^55/, "") ?? "",
    link_avaliacao: atual.link_avaliacao ?? "",
    link_cardapio: atual.link_cardapio ?? "",
    meta_fidelidade: String(atual.meta_fidelidade),
    premio: atual.premio,
  });
  const [cardapio, setCardapio] = useState<CardapioEditado>(() =>
    atual.cardapio.map((c) => ({ cat: c.cat, itens: c.itens.map(([n, d, p]) => [n, d, preco(p)]) })),
  );

  const mudarCardapio = (fazer: (copia: CardapioEditado) => void) =>
    setCardapio((anterior) => {
      const copia = structuredClone(anterior);
      fazer(copia);
      return copia;
    });

  const campo = (nome: keyof typeof campos, rotulo: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {rotulo}
      <input name={nome} value={campos[nome]} onChange={(e) => setCampos({ ...campos, [nome]: e.target.value })} {...extra} />
    </label>
  );

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const dados = new FormData(ev.currentTarget);
        startTransition(() => enviar(dados));
      }}
    >
      {parte === "dados" && (
        <>
      <h2>Dados e links</h2>
      <div className="caixa campos">
        {campo("nome", "Nome do bar", { maxLength: 80 })}
        {campo("slogan", "Slogan", { maxLength: 160 })}
        {campo("instagram", "Instagram", { placeholder: "meubar" })}
        {campo("whatsapp", "WhatsApp", { type: "tel", placeholder: "(11) 99999-9999" })}
        {campo("link_avaliacao", "Link de avaliação no Google", { type: "url", placeholder: "https://…" })}
      </div>

        </>
      )}

      {parte === "cardapio" && (
        <>
      <h2>Fidelidade</h2>
      <div className="caixa campos">
        {campo("meta_fidelidade", "Visitas para ganhar o prêmio", { type: "number", min: 1, max: 50 })}
        {campo("premio", "Prêmio", { maxLength: 120 })}
      </div>

      <h2>Cardápio</h2>
      <div className="caixa campos">
        {campo("link_cardapio", "Já tem cardápio online? Cole o link (opcional)", { type: "url", placeholder: "https://…" })}
        <p className="suave">
          Com o link preenchido, o botão “Cardápio” abre o seu site e os itens abaixo não aparecem para o cliente. Apague o link para voltar ao cardápio daqui.
        </p>
      </div>
      <input type="hidden" name="cardapio" value={JSON.stringify(cardapio)} />
      {cardapio.map((categoria, c) => (
        <fieldset className="caixa categoria" key={c}>
          <div className="linha">
            <input
              aria-label="Nome da categoria"
              placeholder="Categoria"
              value={categoria.cat}
              onChange={(e) => mudarCardapio((m) => (m[c].cat = e.target.value))}
              style={{ flex: "1 1 200px", width: "auto", fontWeight: 700 }}
            />
            <button type="button" className="acao" onClick={() => confirm(`Remover a categoria "${categoria.cat}" e os itens dela?`) && mudarCardapio((m) => m.splice(c, 1))}>
              Remover categoria
            </button>
          </div>
          {categoria.itens.map((item, i) => (
            <div className="itemlinha" key={i}>
              {(["Item", "Descrição", "Preço"] as const).map((rotulo, k) => (
                <input
                  key={rotulo}
                  aria-label={rotulo}
                  placeholder={rotulo}
                  inputMode={k === 2 ? "decimal" : undefined}
                  value={item[k]}
                  onChange={(e) => mudarCardapio((m) => (m[c].itens[i][k] = e.target.value))}
                />
              ))}
              <button type="button" className="acao" aria-label={`Remover ${item[0] || "item"}`} onClick={() => mudarCardapio((m) => m[c].itens.splice(i, 1))}>
                ✕
              </button>
            </div>
          ))}
          <div>
            <button type="button" className="acao" onClick={() => mudarCardapio((m) => m[c].itens.push(["", "", ""]))}>
              + Item
            </button>
          </div>
        </fieldset>
      ))}
      <p>
        <button type="button" className="acao" onClick={() => mudarCardapio((m) => m.push({ cat: "", itens: [["", "", ""]] }))}>
          + Categoria
        </button>
      </p>

        </>
      )}

      <div className={parte === "cardapio" ? "salvar linha" : "linha rodape"}>
        <button className="acao principal" disabled={enviando}>
          {enviando ? "Salvando…" : "Salvar"}
        </button>
        <p className={retorno?.erro ? "erro" : "certo"} role="status">
          {!enviando && (retorno?.erro ?? retorno?.ok)}
        </p>
      </div>
    </form>
  );
}
