"use client";

import { useState, useTransition } from "react";
import { criarAcesso, redefinirAcesso, removerAcesso, type Credencial } from "@/app/admin/actions";
import { quando } from "@/lib/formato";
import { CredencialCaixa, Mensagem, useAcao } from "./Uso";

type Login = { id: string; email: string; ultimoAcesso: string | null };

export default function Acessos({ estabelecimentoId, logins }: { estabelecimentoId: string; logins: Login[] }) {
  const novo = useAcao(criarAcesso, null);
  const [resultado, setResultado] = useState<Credencial>(null);
  const [aviso, setAviso] = useState("");
  const [ocupado, iniciar] = useTransition();

  return (
    <>
      <h2>Acessos ao painel</h2>
      <div className="caixa">
        <p className="suave">
          Cada pessoa com login (dono, supervisor…) entra em <b>/painel</b> e vê este restaurante. Todos têm o mesmo poder.
        </p>
        <ul className="lista">
          {logins.length === 0 && <li className="suave">Ninguém tem acesso ainda.</li>}
          {logins.map((l) => (
            <li key={l.id}>
              <span>
                <b>{l.email}</b>
                <br />
                <span className="suave">{l.ultimoAcesso ? `Último acesso: ${quando(l.ultimoAcesso)}` : "Nunca entrou"}</span>
              </span>
              <span className="linha">
                <button
                  type="button"
                  className="acao"
                  disabled={ocupado}
                  onClick={() =>
                    confirm(`Criar uma senha nova para ${l.email}? A atual deixa de valer.`) &&
                    iniciar(async () => {
                      setAviso("");
                      setResultado(await redefinirAcesso(l.id, estabelecimentoId));
                    })
                  }
                >
                  Nova senha
                </button>
                <button
                  type="button"
                  className="acao"
                  disabled={ocupado}
                  onClick={() =>
                    confirm(`Remover o acesso de ${l.email}? O login é apagado.`) &&
                    iniciar(async () => {
                      setResultado(null);
                      const r = await removerAcesso(l.id, estabelecimentoId);
                      setAviso(r?.erro ?? r?.ok ?? "");
                    })
                  }
                >
                  Remover
                </button>
              </span>
            </li>
          ))}
        </ul>
        {aviso && <p className="certo" role="status">{aviso}</p>}
        {resultado?.erro && <p className="erro" role="alert">{resultado.erro}</p>}
        {resultado && <CredencialCaixa c={resultado} />}

        <form className="linha" onSubmit={novo.aoEnviar}>
          <input type="hidden" name="id" value={estabelecimentoId} />
          <input className="medio" name="email" type="email" placeholder="E-mail do novo acesso" aria-label="E-mail do novo acesso" autoComplete="off" required />
          <button className="acao principal" disabled={novo.enviando}>
            Criar acesso
          </button>
          {novo.retorno?.erro && <Mensagem retorno={novo.retorno} enviando={novo.enviando} />}
        </form>
        {!novo.enviando && novo.retorno?.senha && <CredencialCaixa c={novo.retorno} />}
      </div>
    </>
  );
}
