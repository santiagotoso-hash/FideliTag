"use client";

import { startTransition, useActionState } from "react";
import { salvarConfigFila } from "@/app/painel/fila-actions";

type Props = {
  config: {
    prazo_min: number;
    extra_min: number;
    ausencias_limite: number;
    max_pessoas: number;
    exigir_codigo: boolean;
    canal_app: boolean;
    canal_whatsapp_manual: boolean;
  };
  codigo: string | null;
};

const NUMEROS = [
  ["prazo_min", "Prazo para chegar (minutos)"],
  ["extra_min", "Tempo extra (minutos)"],
  ["ausencias_limite", "Ausências até sugerir remoção"],
  ["max_pessoas", "Máximo de pessoas por grupo"],
] as const;

export default function ConfigFila({ config, codigo }: Props) {
  const [retorno, enviar, enviando] = useActionState(salvarConfigFila, null);
  return (
    <form
      className="caixa campos"
      action={enviar}
      onSubmit={(ev) => {
        ev.preventDefault();
        const dados = new FormData(ev.currentTarget);
        startTransition(() => enviar(dados));
      }}
    >
      {NUMEROS.map(([nome, rotulo]) => (
        <label key={nome}>
          {rotulo}
          <input name={nome} inputMode="numeric" maxLength={2} defaultValue={config[nome]} required />
        </label>
      ))}
      <label className="marcar">
        <input type="checkbox" name="exigir_codigo" defaultChecked={config.exigir_codigo} />
        <span>Exigir código do dia para entrar</span>
      </label>
      {codigo ? (
        <label>
          Código de hoje (4 números, pode trocar)
          <input type="hidden" name="codigo_atual" value={codigo} />
          <input key={codigo} name="codigo" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" defaultValue={codigo} />
          <span className="suave">Amanhã o sistema sorteia um novo.</span>
        </label>
      ) : (
        <p className="suave">Ligue a opção acima e salve para ver e trocar o código de hoje.</p>
      )}
      <label className="marcar">
        <input type="checkbox" name="canal_app" defaultChecked={config.canal_app} />
        <span>Avisar pela página do cliente (som e vibração)</span>
      </label>
      <label className="marcar">
        <input type="checkbox" name="canal_whatsapp_manual" defaultChecked={config.canal_whatsapp_manual} />
        <span>Botão “Enviar WhatsApp” no painel</span>
      </label>
      <label className="marcar">
        <input type="checkbox" disabled />
        <span className="suave">WhatsApp automático (API oficial): em breve</span>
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
  );
}
