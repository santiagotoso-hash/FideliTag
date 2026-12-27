"use client";

import { useActionState, useState } from "react";
import { pedirPeloCodigo } from "@/app/e/[slug]/actions";

/** Plano B: o cliente digita o código impresso no chaveiro. A aprovação continua obrigatória. */
export default function SemNfc({ slug }: { slug: string }) {
  const [aberto, setAberto] = useState(false);
  const [erro, enviar, enviando] = useActionState(pedirPeloCodigo, null);

  if (!aberto) {
    return (
      <button type="button" className="semnfc" onClick={() => setAberto(true)}>
        Meu celular não tem NFC
      </button>
    );
  }
  return (
    <form action={enviar} className="semnfc-form">
      <input type="hidden" name="slug" value={slug} />
      <label htmlFor="codigo">Código escrito no chaveiro do garçom</label>
      <input id="codigo" name="codigo" placeholder="G01" maxLength={8} autoCapitalize="characters" autoComplete="off" required />
      <p className="erro-codigo" role="alert">
        {erro}
      </p>
      <button className="big" disabled={enviando}>
        Pedir carimbo
      </button>
    </form>
  );
}
