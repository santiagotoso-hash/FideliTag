"use client";

import { startTransition, useActionState } from "react";
import CampoSenha from "@/components/painel/CampoSenha";
import { entrarAdmin } from "../actions";

export default function EntrarAdmin() {
  const [retorno, enviar, enviando] = useActionState(entrarAdmin, null);
  return (
    <form
      className="entrada caixa"
      action={enviar}
      onSubmit={(ev) => {
        ev.preventDefault();
        const dados = new FormData(ev.currentTarget);
        startTransition(() => enviar(dados));
      }}
    >
      <h1>Admin LitoCode</h1>
      <label>
        E-mail
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Senha
        <CampoSenha name="senha" autoComplete="current-password" required />
      </label>
      <p className="erro" role="alert">
        {retorno?.erro}
      </p>
      <button className="acao principal" disabled={enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
