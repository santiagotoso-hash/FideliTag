"use client";

import { useState, useTransition } from "react";
import { criarAdmin, redefinirAdmin, removerAdmin, type Credencial } from "@/app/admin/actions";
import { quando } from "@/lib/formato";
import { CredencialCaixa, Mensagem, useAcao } from "./Uso";

type Admin = { id: string; email: string; ultimoAcesso: string | null; eu: boolean };

export default function Administradores({ admins }: { admins: Admin[] }) {
  const novo = useAcao(criarAdmin, null);
  const [aviso, setAviso] = useState<{ erro?: string; ok?: string } | null>(null);
  const [resultado, setResultado] = useState<Credencial>(null);
  const [ocupado, iniciar] = useTransition();

  return (
    <>
      <h2>Administradores da LitoCode</h2>
      <div className="caixa">
        <p className="suave">Quem está aqui cria restaurantes e acessos. Não é para donos de bar.</p>
        <ul className="lista">
          {admins.map((a) => (
            <li key={a.id}>
              <span>
                <b>{a.email}</b> {a.eu && <span className="suave">(você)</span>}
                <br />
                <span className="suave">{a.ultimoAcesso ? `Último acesso: ${quando(a.ultimoAcesso)}` : "Nunca entrou"}</span>
              </span>
              {a.eu ? (
                <a className="acao" href="/admin/conta">
                  Trocar minha senha
                </a>
              ) : (
                <span className="linha">
                  <button
                    type="button"
                    className="acao"
                    disabled={ocupado}
                    onClick={() =>
                      confirm(`Criar uma senha nova para ${a.email}? A atual deixa de valer.`) &&
                      iniciar(async () => {
                        setAviso(null);
                        setResultado(await redefinirAdmin(a.id));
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
                      confirm(`Remover ${a.email}? O login é apagado.`) &&
                      iniciar(async () => {
                        setResultado(null);
                        setAviso(await removerAdmin(a.id));
                      })
                    }
                  >
                    Remover
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
        <Mensagem retorno={aviso} />
        {resultado?.erro && <Mensagem retorno={resultado} />}
        {resultado && <CredencialCaixa c={resultado} />}
        <form className="linha" onSubmit={novo.aoEnviar}>
          <input className="medio" name="email" type="email" placeholder="E-mail do novo administrador" aria-label="E-mail do novo administrador" autoComplete="off" required />
          <button className="acao principal" disabled={novo.enviando}>
            Criar administrador
          </button>
          {novo.retorno?.erro && <Mensagem retorno={novo.retorno} enviando={novo.enviando} />}
        </form>
        {!novo.enviando && novo.retorno?.senha && <CredencialCaixa c={novo.retorno} />}
      </div>
    </>
  );
}
