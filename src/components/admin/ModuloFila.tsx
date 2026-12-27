"use client";

import { startTransition, useActionState } from "react";
import { definirModuloFila } from "@/app/admin/actions";

/** Liga e desliga o módulo adicional de fila de espera. Só o admin da plataforma vê. */
export default function ModuloFila({ id, ativo }: { id: string; ativo: boolean }) {
  const [retorno, enviar, enviando] = useActionState(definirModuloFila, null);
  return (
    <>
      <h2>Fila Digital (adicional)</h2>
      <form
        className="caixa campos"
        action={enviar}
        onSubmit={(ev) => {
          ev.preventDefault();
          const dados = new FormData(ev.currentTarget);
          startTransition(() => enviar(dados));
        }}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="ativo" value={ativo ? "nao" : "sim"} />
        <p>
          <b>{ativo ? "Ligada" : "Desligada"}</b>
          <br />
          <span className="suave">
            {ativo ? "O restaurante tem o módulo de fila de espera." : "Sem o módulo, as telas da fila não aparecem e o servidor recusa as operações."}
          </span>
        </p>
        <div className="linha">
          <button className="acao principal" disabled={enviando}>
            {enviando ? "Salvando…" : ativo ? "Desligar a fila" : "Ligar a fila"}
          </button>
          <span className={retorno?.erro ? "erro" : "certo"} role="status">
            {!enviando && (retorno?.erro ?? retorno?.ok)}
          </span>
        </div>
      </form>
    </>
  );
}
