// Regras da fila sem dependências, para poderem ser testadas. Transições e ordem ficam no banco (migração da fila).
import { normalizarWhatsApp } from "./cadastro.ts";

export type OrigemFila = "qr" | "manual";

/** Valida a entrada na fila. No cadastro manual, o WhatsApp é opcional (cliente sem celular). */
export function lerEntrada(campos: Record<string, string>, origem: OrigemFila) {
  const v = (k: string) => (campos[k] ?? "").trim();
  const erro = (campo: "nome" | "whatsapp" | "pessoas", mensagem: string) => ({ erro: mensagem, campo }) as const;

  const nome = v("nome").replace(/\s+/g, " ");
  if (nome.length < 2 || nome.length > 80) return erro("nome", "Digite o nome.");

  const digitado = v("whatsapp");
  const whatsapp = digitado ? normalizarWhatsApp(digitado) : null;
  if ((digitado || origem === "qr") && !whatsapp) return erro("whatsapp", "Confira o WhatsApp com DDD.");

  const pessoas = Number(v("pessoas"));
  if (!Number.isInteger(pessoas) || pessoas < 1 || pessoas > 50) return erro("pessoas", "Informe quantas pessoas.");

  return { dados: { nome, whatsapp, pessoas } } as const;
}
