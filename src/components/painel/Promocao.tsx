"use client";

import { useState, useTransition } from "react";
import type { Retorno } from "@/app/painel/actions";
import { criarPromocao, marcarEnvio, retirarConsentimento } from "@/app/painel/promo-actions";
import { linkDaPromocao } from "@/lib/promo";
import { reduzir } from "@/lib/reduzir";

type Props = {
  atual: { id: string; mensagem: string; imagem: string; endereco: string } | null;
  destinatarios: { id: string; nome: string; whatsapp: string; enviado: boolean }[];
};

export default function Promocao({ atual, destinatarios }: Props) {
  const [mensagem, setMensagem] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [retorno, setRetorno] = useState<Retorno>(null);
  const [ocupado, iniciar] = useTransition();
  const enviados = destinatarios.filter((d) => d.enviado).length;

  return (
    <>
      <h2>Promoção</h2>
      <form
        className="caixa promo"
        onSubmit={(ev) => {
          ev.preventDefault();
          const formulario = ev.currentTarget;
          iniciar(async () => {
            setRetorno(null);
            if (!arquivo) return setRetorno({ erro: "Escolha a imagem da promoção." });
            try {
              const dados = new FormData();
              dados.set("mensagem", mensagem);
              dados.set("arquivo", await reduzir(arquivo, 1600, "image/jpeg"));
              const resultado = await criarPromocao(dados);
              setRetorno(resultado);
              if (resultado?.ok) {
                setMensagem("");
                setArquivo(null);
                formulario.reset();
              }
            } catch {
              setRetorno({ erro: "Não deu para ler essa imagem. Use JPG ou PNG." });
            }
          });
        }}
      >
        <label>
          Imagem
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        <label>
          Mensagem
          <textarea rows={3} maxLength={500} value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder="Sexta tem chope em dobro até as 20h!" />
        </label>
        <div className="linha">
          <button className="acao principal" disabled={ocupado}>
            {ocupado ? "Salvando…" : "Criar promoção"}
          </button>
          <p className={retorno?.erro ? "erro" : "certo"} role="status">
            {retorno?.erro ?? retorno?.ok}
          </p>
        </div>
      </form>

      {atual && (
        <div className="caixa promo">
          <div className="linha">
            <img src={atual.imagem} alt="Imagem da promoção atual" />
            <div>
              <p>{atual.mensagem}</p>
              <a className="suave" href={atual.endereco} target="_blank">
                Ver como o cliente vê
              </a>
            </div>
          </div>
          <b>
            {destinatarios.length === 0
              ? "Nenhum cliente aceitou promoções ainda."
              : `WhatsApp aberto para ${enviados} de ${destinatarios.length}`}
          </b>
          <ul className="lista fila">
            {destinatarios.map((d) => (
              <li key={d.id}>
                <span>
                  {d.enviado ? "✓ " : ""}
                  {d.nome}
                </span>
                <span className="linha">
                  <a
                    className={d.enviado ? "acao" : "acao principal"}
                    href={linkDaPromocao(d.whatsapp, d.nome, atual.mensagem, atual.endereco)}
                    target="_blank"
                    rel="noopener"
                    onClick={() => iniciar(() => marcarEnvio(atual.id, d.id))}
                  >
                    {d.enviado ? "Enviar de novo" : "Enviar"}
                  </a>
                  <button
                    type="button"
                    className="acao"
                    onClick={() => confirm(`${d.nome} não quer mais receber promoções?`) && iniciar(() => retirarConsentimento(d.id))}
                  >
                    Não enviar mais
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="suave">
            Cada botão abre o WhatsApp com o texto pronto: confira e toque em enviar. Vá com calma: muitas mensagens seguidas para quem não tem o seu número
            salvo podem fazer o WhatsApp bloquear a conta.
          </p>
        </div>
      )}
    </>
  );
}
