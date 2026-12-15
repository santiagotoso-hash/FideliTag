"use client";

import { startTransition, useActionState } from "react";
import type { Retorno } from "@/app/painel/actions";

type Props = { automatico: boolean; acao: (anterior: Retorno, form: FormData) => Promise<Retorno>; id?: string };

/** Escolhe como o carimbo é confirmado: o garçom aprova, ou nasce sozinho ao encostar no chaveiro. */
export default function ModoCarimbo({ automatico, acao, id }: Props) {
  const [retorno, enviar, enviando] = useActionState(acao, null);
  return (
    <>
      <h2>Como o carimbo é confirmado</h2>
      <form
        className="caixa campos modo"
        onSubmit={(ev) => {
          ev.preventDefault();
          const dados = new FormData(ev.currentTarget);
          startTransition(() => enviar(dados));
        }}
      >
        {id && <input type="hidden" name="id" value={id} />}
        <label className="marcar">
          <input type="radio" name="modo" value="garcom" defaultChecked={!automatico} />
          <span>
            <b>Pelo garçom (mais seguro)</b>
            <br />
            <span className="suave">O cliente encosta no chaveiro e o garçom toca em Aprovar. Só vale com o garçom conferindo.</span>
          </span>
        </label>
        <label className="marcar">
          <input type="radio" name="modo" value="automatico" defaultChecked={automatico} />
          <span>
            <b>Automático ao encostar o chaveiro</b>
            <br />
            <span className="suave">
              O carimbo nasce na hora, sem aprovação. Continua valendo 1 por dia e o horário de funcionamento. Atenção: quem ler o link do chaveiro com o
              celular consegue carimbar de qualquer lugar, uma vez por dia, sem estar no restaurante. Quem digita o código (sem NFC) segue precisando da
              aprovação do garçom.
            </span>
          </span>
        </label>
        <div className="linha">
          <button className="acao principal" disabled={enviando}>
            {enviando ? "Salvando…" : "Salvar"}
          </button>
          <span className={retorno?.erro ? "erro" : "certo"} role="status">
            {!enviando && (retorno?.erro ?? retorno?.ok)}
          </span>
        </div>
      </form>
    </>
  );
}
