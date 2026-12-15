"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import type { Retorno } from "@/app/painel/actions";
import { criarPromocao, destinatariosDaPromocao, marcarEnvio, retirarConsentimento, type Destinatario } from "@/app/painel/promo-actions";
import { enviarPromocaoWhatsapp } from "@/app/painel/whatsapp-actions";
import { linkDaPromocao } from "@/lib/promo";
import { reduzir } from "@/lib/reduzir";

export type PromocaoCard = { id: string; titulo: string; mensagem: string; imagem: string; criadoEm: string };
type Props = {
  promocoes: PromocaoCard[];
  /** https://endereco-do-site, para montar o link público de cada promoção. */
  origem: string;
  /** WhatsApp automático ligado para promoções. */
  automatico?: boolean;
};

export default function Promocao({ promocoes, origem, automatico }: Props) {
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [retorno, setRetorno] = useState<Retorno>(null);
  const [ocupado, iniciar] = useTransition();
  const [aberta, setAberta] = useState<PromocaoCard | null>(null);

  return (
    <>
      <h2>Promoções</h2>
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
              dados.set("titulo", titulo);
              dados.set("mensagem", mensagem);
              dados.set("arquivo", await reduzir(arquivo, 1600, "image/jpeg"));
              const resultado = await criarPromocao(dados);
              setRetorno(resultado);
              if (resultado?.ok) {
                setTitulo("");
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
          Título
          <input value={titulo} maxLength={80} onChange={(e) => setTitulo(e.target.value)} placeholder="Chope em dobro" />
        </label>
        <label>
          Imagem
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        <label>
          Texto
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

      {promocoes.length > 0 && (
        <>
          <p className="suave">Toque em uma promoção para ampliar e enviar aos clientes.</p>
          <div className="promos">
            {promocoes.map((p) => (
              <button key={p.id} type="button" className="cartao-promo" onClick={() => setAberta(p)}>
                <img src={p.imagem} alt="" loading="lazy" />
                <span className="titulo">{p.titulo || "Sem título"}</span>
                <span className="resumo">{p.mensagem}</span>
                <span className="suave">{p.criadoEm}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {aberta && <Ampliada promocao={aberta} origem={origem} automatico={!!automatico} aoFechar={() => setAberta(null)} />}
    </>
  );
}

function Ampliada({ promocao, origem, automatico, aoFechar }: { promocao: PromocaoCard; origem: string; automatico: boolean; aoFechar: () => void }) {
  const [lista, setLista] = useState<Destinatario[] | null>(null);
  const [retorno, setRetorno] = useState<Retorno>(null);
  const [ocupado, iniciar] = useTransition();
  const endereco = `${origem}/p/${promocao.id}`;

  const carregar = useCallback(async () => setLista(await destinatariosDaPromocao(promocao.id)), [promocao.id]);
  useEffect(() => {
    void carregar();
  }, [carregar]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  const enviados = lista?.filter((d) => d.enviado).length ?? 0;
  const marcar = (id: string) => setLista((l) => l && l.map((d) => (d.id === id ? { ...d, enviado: true } : d)));

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={promocao.titulo || "Promoção"}>
      <div className="fundo" onClick={aoFechar} />
      <div className="conteudo">
        <button type="button" className="x" onClick={aoFechar} aria-label="Fechar">
          ✕
        </button>
        <img className="grande" src={promocao.imagem} alt={promocao.titulo || "Imagem da promoção"} />
        <h3>{promocao.titulo || "Sem título"}</h3>
        <p>{promocao.mensagem}</p>
        <a className="suave" href={endereco} target="_blank" rel="noopener">
          Ver como o cliente vê
        </a>

        <h4>Enviar aos clientes</h4>
        {lista === null ? (
          <p className="suave">Carregando…</p>
        ) : lista.length === 0 ? (
          <p className="suave">Nenhum cliente aceitou promoções ainda.</p>
        ) : (
          <>
            <b>
              WhatsApp aberto para {enviados} de {lista.length}
            </b>
            {automatico && (
              <div className="linha">
                <button
                  type="button"
                  className="acao principal"
                  disabled={ocupado || enviados === lista.length}
                  onClick={() =>
                    confirm("Enviar esta promoção pelo WhatsApp automático para quem ainda não recebeu? Vai em lotes de 20.") &&
                    iniciar(async () => {
                      setRetorno(null);
                      setRetorno(await enviarPromocaoWhatsapp(promocao.id));
                      await carregar();
                    })
                  }
                >
                  {ocupado ? "Enviando…" : "Enviar pelo WhatsApp automático"}
                </button>
                <span className={retorno?.erro ? "erro" : "certo"} role="status">
                  {retorno?.erro ?? retorno?.ok}
                </span>
              </div>
            )}
            <ul className="lista fila">
              {lista.map((d) => (
                <li key={d.id}>
                  <span>
                    {d.enviado ? "✓ " : ""}
                    {d.nome}
                  </span>
                  <span className="linha">
                    <a
                      className={d.enviado ? "acao" : "acao principal"}
                      href={linkDaPromocao(d.whatsapp, d.nome, promocao.mensagem, endereco, promocao.titulo)}
                      target="_blank"
                      rel="noopener"
                      onClick={() => {
                        marcar(d.id);
                        iniciar(() => marcarEnvio(promocao.id, d.id));
                      }}
                    >
                      {d.enviado ? "Enviar de novo" : "Enviar"}
                    </a>
                    <button
                      type="button"
                      className="acao"
                      onClick={() =>
                        confirm(`${d.nome} não quer mais receber promoções?`) &&
                        iniciar(async () => {
                          await retirarConsentimento(d.id);
                          setLista((l) => l && l.filter((x) => x.id !== d.id));
                        })
                      }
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
          </>
        )}
      </div>
    </div>
  );
}
