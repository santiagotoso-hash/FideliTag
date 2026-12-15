"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { Retorno } from "@/app/painel/actions";
import CampoSenha from "./CampoSenha";

type Props = {
  acao: (anterior: Retorno, form: FormData) => Promise<Retorno>;
  titulo: string;
  botao: string;
  className?: string;
  children: ReactNode;
  rodape?: ReactNode;
};

/** Formulário do painel: envia sem limpar os campos e mostra erro ou confirmação. */
export default function Formulario({ acao, titulo, botao, className = "entrada caixa", children, rodape }: Props) {
  const [retorno, enviar, enviando] = useActionState(acao, null);
  return (
    <form
      className={className}
      action={enviar}
      onSubmit={(ev) => {
        ev.preventDefault();
        const dados = new FormData(ev.currentTarget);
        startTransition(() => enviar(dados));
      }}
    >
      <h1>{titulo}</h1>
      {children}
      <p className={retorno?.erro ? "erro" : "certo"} role="status">
        {!enviando && (retorno?.erro ?? retorno?.ok)}
      </p>
      <button className="acao principal" disabled={enviando}>
        {enviando ? "Enviando…" : botao}
      </button>
      {rodape}
    </form>
  );
}

export function CamposDeSenhaNova() {
  return (
    <>
      <label>
        Nova senha (mínimo 8 caracteres)
        <CampoSenha name="nova" autoComplete="new-password" minLength={8} required />
      </label>
      <label>
        Repita a nova senha
        <CampoSenha name="repetida" autoComplete="new-password" minLength={8} required />
      </label>
    </>
  );
}
