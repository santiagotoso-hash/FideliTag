"use client";

import { useState } from "react";
import { salvarHorarios } from "@/app/painel/equipe-actions";
import { DIAS, type Horarios as Tipo } from "@/lib/horario";
import Formulario from "./Formulario";

export default function Horarios({ atual }: { atual: Tipo }) {
  const [campos, setCampos] = useState<Record<string, string>>(() =>
    Object.fromEntries(DIAS.flatMap((_, d) => [[`abre${d}`, atual[d]?.[0] ?? ""], [`fecha${d}`, atual[d]?.[1] ?? ""]])),
  );
  const hora = (nome: string, rotulo: string) => (
    <input type="time" name={nome} aria-label={rotulo} value={campos[nome]} onChange={(e) => setCampos({ ...campos, [nome]: e.target.value })} />
  );

  return (
    <Formulario acao={salvarHorarios} titulo="Horário de funcionamento" botao="Salvar horários" className="caixa secao">
      <p className="suave">
        O carimbo só vale neste horário, com 1 hora de tolerância após fechar. Dia em branco = fechado. Tudo em branco = vale sempre.
      </p>
      {DIAS.map((dia, d) => (
        <div className="turno" key={dia}>
          <span>{dia}</span>
          {hora(`abre${d}`, `${dia}: abre`)}
          {hora(`fecha${d}`, `${dia}: fecha`)}
        </div>
      ))}
    </Formulario>
  );
}
