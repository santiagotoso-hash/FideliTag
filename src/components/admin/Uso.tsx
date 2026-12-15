"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { Credencial } from "@/app/admin/actions";

/** Envia o formulário sem limpar os campos e devolve o retorno da ação. */
export function useAcao(acao: (anterior: Credencial, form: FormData) => Promise<Credencial>, inicial: Credencial = null) {
  const [retorno, enviar, enviando] = useActionState(acao, inicial);
  const aoEnviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const dados = new FormData(ev.currentTarget);
    startTransition(() => enviar(dados));
  };
  return { retorno, aoEnviar, enviando };
}

export function Mensagem({ retorno, enviando }: { retorno: { erro?: string; ok?: string } | null; enviando?: boolean }) {
  return (
    <span className={retorno?.erro ? "erro" : "certo"} role="status">
      {!enviando && (retorno?.erro ?? retorno?.ok)}
    </span>
  );
}

/** Login novo: a senha provisória só aparece agora, então vem com botão de copiar. */
export function CredencialCaixa({ c }: { c: NonNullable<Credencial> }) {
  const [copiado, setCopiado] = useState(false);
  if (!c.senha) return null;
  const texto = `E-mail: ${c.email}\nSenha provisória: ${c.senha}`;
  return (
    <div className="caixa credencial" role="status">
      <b>{c.ok}</b>
      <p>
        E-mail: <code>{c.email}</code>
        <br />
        Senha provisória: <code>{c.senha}</code>
      </p>
      <p className="erro">Anote agora: esta senha não aparece de novo.</p>
      <div className="linha">
        <button
          type="button"
          className="acao principal"
          onClick={async () => {
            await navigator.clipboard.writeText(texto);
            setCopiado(true);
          }}
        >
          {copiado ? "Copiado" : "Copiar e-mail e senha"}
        </button>
      </div>
    </div>
  );
}
