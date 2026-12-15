"use client";

import { startTransition, useActionState, useTransition, type FormEvent } from "react";
import type { Retorno } from "@/app/painel/actions";
import { ativarChaveiro, ativarGarcom, criarChaveiro, criarGarcom, definirPin, vincularChaveiro } from "@/app/painel/equipe-actions";

type Garcom = { id: string; nome: string; ativo: boolean; bloqueado: boolean };
type Chaveiro = { id: string; rotulo: string; ativo: boolean; garcomId: string | null; link: string; qr: string };

function useFormulario(acao: (a: Retorno, f: FormData) => Promise<Retorno>) {
  const [retorno, enviar, enviando] = useActionState(acao, null);
  const aoEnviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const dados = new FormData(ev.currentTarget);
    startTransition(() => enviar(dados));
  };
  const mensagem = (
    <span className={retorno?.erro ? "erro" : "certo"} role="status">
      {!enviando && (retorno?.erro ?? retorno?.ok)}
    </span>
  );
  return { aoEnviar, enviando, mensagem };
}

function LinhaGarcom({ g }: { g: Garcom }) {
  const pin = useFormulario(definirPin);
  const [mudando, iniciar] = useTransition();
  return (
    <li>
      <span>
        <b>{g.nome}</b> {!g.ativo && <span className="suave">(desativado)</span>}
        {g.bloqueado && <span className="erro"> PIN bloqueado</span>}
      </span>
      <form className="linha" onSubmit={pin.aoEnviar}>
        <input type="hidden" name="id" value={g.id} />
        <input className="curto" name="pin" inputMode="numeric" maxLength={6} placeholder="Novo PIN" aria-label={`Novo PIN de ${g.nome}`} />
        <button className="acao" disabled={pin.enviando}>
          Trocar PIN
        </button>
        <button type="button" className="acao" disabled={mudando} onClick={() => iniciar(() => ativarGarcom(g.id, !g.ativo))}>
          {g.ativo ? "Desativar" : "Reativar"}
        </button>
        {pin.mensagem}
      </form>
    </li>
  );
}

export default function Equipe({ garcons, chaveiros, enderecoGarcom }: { garcons: Garcom[]; chaveiros: Chaveiro[]; enderecoGarcom: string }) {
  const novoGarcom = useFormulario(criarGarcom);
  const novoChaveiro = useFormulario(criarChaveiro);
  const [mudando, iniciar] = useTransition();
  const ativos = garcons.filter((g) => g.ativo);

  return (
    <>
      <h2>Garçons</h2>
      <div className="caixa">
        <p className="suave">
          O garçom abre no celular dele:{" "}
          <a href={enderecoGarcom} target="_blank">
            {enderecoGarcom}
          </a>
        </p>
        <ul className="lista">
          {garcons.map((g) => (
            <LinhaGarcom key={g.id} g={g} />
          ))}
        </ul>
        <form className="linha" onSubmit={novoGarcom.aoEnviar}>
          <input className="medio" name="nome" placeholder="Nome do garçom" aria-label="Nome do garçom" maxLength={40} />
          <input className="curto" name="pin" inputMode="numeric" maxLength={6} placeholder="PIN" aria-label="PIN do novo garçom" />
          <button className="acao principal" disabled={novoGarcom.enviando}>
            Adicionar garçom
          </button>
          {novoGarcom.mensagem}
        </form>
      </div>

      <h2>Chaveiros</h2>
      <div className="caixa">
        <ul className="lista">
          {chaveiros.map((c) => (
            <li key={c.id}>
              <div className="chaveiro">
                <b>
                  {c.rotulo} {!c.ativo && <span className="suave">(desativado)</span>}
                </b>
                <code>{c.link}</code>
                <details>
                  <summary>QR code do link</summary>
                  <div className="qr" dangerouslySetInnerHTML={{ __html: c.qr }} />
                </details>
              </div>
              <div className="linha">
                <select
                  aria-label={`Garçom do chaveiro ${c.rotulo}`}
                  value={c.garcomId ?? ""}
                  disabled={mudando}
                  onChange={(e) => iniciar(() => vincularChaveiro(c.id, e.target.value))}
                >
                  <option value="">Sem garçom (só o dono aprova)</option>
                  {garcons.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nome}
                    </option>
                  ))}
                </select>
                <button type="button" className="acao" disabled={mudando} onClick={() => iniciar(() => ativarChaveiro(c.id, !c.ativo))}>
                  {c.ativo ? "Desativar" : "Reativar"}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <form className="linha" onSubmit={novoChaveiro.aoEnviar}>
          <select name="garcom" aria-label="Garçom do novo chaveiro">
            <option value="">Sem garçom</option>
            {ativos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
          <button className="acao principal" disabled={novoChaveiro.enviando}>
            Criar chaveiro
          </button>
          {novoChaveiro.mensagem}
        </form>
      </div>
    </>
  );
}
