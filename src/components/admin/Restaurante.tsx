"use client";

import { useTransition } from "react";
import { ativarRestaurante, renomearRestaurante } from "@/app/admin/actions";
import { Mensagem, useAcao } from "./Uso";

export default function Restaurante({ id, nome, ativo }: { id: string; nome: string; ativo: boolean }) {
  const renomear = useAcao(renomearRestaurante, null);
  const [mudando, iniciar] = useTransition();
  return (
    <div className="caixa">
      <form className="linha" onSubmit={renomear.aoEnviar}>
        <input type="hidden" name="id" value={id} />
        <input className="medio" name="nome" defaultValue={nome} aria-label="Nome do restaurante" maxLength={80} required />
        <button className="acao" disabled={renomear.enviando}>
          Salvar nome
        </button>
        <Mensagem retorno={renomear.retorno} enviando={renomear.enviando} />
      </form>
      <div className="linha situacao">
        <span>
          Situação: <b>{ativo ? "No ar" : "Desativado"}</b>
        </span>
        <button
          type="button"
          className="acao"
          disabled={mudando}
          onClick={() =>
            (ativo ? confirm(`Desativar ${nome}? A página e os toques das tags saem do ar até reativar. Nada é apagado.`) : true) &&
            iniciar(() => ativarRestaurante(id, !ativo))
          }
        >
          {ativo ? "Desativar" : "Reativar"}
        </button>
      </div>
    </div>
  );
}
