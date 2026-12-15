"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import CampoSenha from "@/components/painel/CampoSenha";
import { ZAP_LITOCODE } from "@/lib/litocode";
import { entrar } from "../actions";

export default function Entrar() {
  const [retorno, enviar, enviando] = useActionState(entrar, null);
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
      <h1>Painel Gastronômico</h1>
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
      <Link className="suave" href="/painel/esqueci">
        Esqueci minha senha
      </Link>
      <footer className="assinatura">
        <span className="marca suave">
          <img src="/litocode.png" alt="" width={32} height={32} />
          Um sistema da LitoCode
        </span>
        <a className="acao" href={ZAP_LITOCODE} target="_blank" rel="noopener">
          Falar no WhatsApp
        </a>
      </footer>
    </form>
  );
}
