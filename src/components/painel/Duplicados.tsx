"use client";

import { useState, useTransition } from "react";
import type { Retorno } from "@/app/painel/actions";
import { juntarClientes } from "@/app/painel/clientes-actions";

export type Duplicado = { id: string; nome: string; whatsapp: string; visitas: number; carimbos: number; ultimaVisita: string };

/** Cadastros que parecem ser a mesma pessoa. O dono escolhe qual manter e junta. */
export default function Duplicados({ grupos }: { grupos: Duplicado[][] }) {
  const [aviso, setAviso] = useState<Retorno>(null);
  const [ocupado, iniciar] = useTransition();
  if (grupos.length === 0 && !aviso) return null;

  return (
    <>
      <h2>Possíveis cadastros duplicados</h2>
      <p className="suave">
        Mesmo primeiro nome e mesmo aniversário, com WhatsApp diferente. Se for a mesma pessoa, escolha qual cadastro manter e junte: visitas, carimbos e
        aparelhos passam para ele e os outros são apagados. <b>Não dá para desfazer.</b>
      </p>
      {aviso && (
        <p className={aviso.erro ? "erro" : "certo"} role="status">
          {aviso.erro ?? aviso.ok}
        </p>
      )}
      {grupos.map((grupo) => (
        <form
          key={grupo.map((c) => c.id).join()}
          className="caixa duplicado"
          onSubmit={(ev) => {
            ev.preventDefault();
            const dados = new FormData(ev.currentTarget);
            const mantido = grupo.find((c) => c.id === dados.get("manter"));
            if (!mantido) return;
            const outros = grupo.filter((c) => c !== mantido).map((c) => `${c.nome} (${c.whatsapp})`);
            if (!confirm(`Manter ${mantido.nome} (${mantido.whatsapp}) e apagar ${outros.join(" e ")}? Os carimbos e as visitas passam para o cadastro mantido. Não dá para desfazer.`)) return;
            iniciar(async () => setAviso(await juntarClientes(null, dados)));
          }}
        >
          {grupo.map((c) => (
            <label key={c.id} className="marcar">
              <input type="hidden" name="ids" value={c.id} />
              <input type="radio" name="manter" value={c.id} defaultChecked={c === grupo[0]} />
              <span>
                <b>{c.nome}</b> · {c.whatsapp}
                <br />
                <span className="suave">
                  {c.visitas} {c.visitas === 1 ? "visita" : "visitas"} · {c.carimbos} {c.carimbos === 1 ? "carimbo" : "carimbos"} · última visita: {c.ultimaVisita}
                </span>
              </span>
            </label>
          ))}
          <div className="linha">
            <button className="acao principal" disabled={ocupado}>
              {ocupado ? "Juntando…" : "Juntar no cadastro escolhido"}
            </button>
            <span className="suave">Fica o cadastro marcado.</span>
          </div>
        </form>
      ))}
    </>
  );
}
