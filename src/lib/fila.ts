// Regras da fila sem dependências, para poderem ser testadas. Transições e ordem ficam no banco (migração da fila).
import { lerAniversario, normalizarWhatsApp } from "./cadastro.ts";

export type OrigemFila = "qr" | "manual";

/** Valida a entrada na fila. No cadastro manual, o WhatsApp é opcional (cliente sem celular). */
export function lerEntrada(campos: Record<string, string>, origem: OrigemFila) {
  const v = (k: string) => (campos[k] ?? "").trim();
  const erro = (campo: "nome" | "whatsapp" | "pessoas" | "aniversario", mensagem: string) => ({ erro: mensagem, campo }) as const;

  const nome = v("nome").replace(/\s+/g, " ");
  if (nome.length < 2 || nome.length > 80) return erro("nome", "Digite o nome.");

  const digitado = v("whatsapp");
  const whatsapp = digitado ? normalizarWhatsApp(digitado) : null;
  if ((digitado || origem === "qr") && !whatsapp) return erro("whatsapp", "Confira o WhatsApp com DDD.");

  const pessoas = Number(v("pessoas"));
  if (!Number.isInteger(pessoas) || pessoas < 1 || pessoas > 50) return erro("pessoas", "Informe quantas pessoas.");

  // Pelo QR o aniversário é obrigatório; no cadastro manual não se pede.
  if (origem === "manual") return { dados: { nome, whatsapp, pessoas } } as const;
  const aniversario = lerAniversario(v("dia"), v("mes"));
  if (!aniversario || aniversario === "invalido") return erro("aniversario", "Informe o dia e o mês do seu aniversário.");
  return { dados: { nome, whatsapp, pessoas, ...aniversario } } as const;
}

/** Mensagem do WhatsApp manual. `restanteMs` é o tempo que falta no momento do envio. */
export function mensagemFila(d: { nome: string; pessoas: number; restaurante: string; restanteMs: number; link: string }): string {
  const minutos = Math.max(1, Math.ceil(d.restanteMs / 60_000));
  return (
    `Oi, ${d.nome}! Sua mesa para ${d.pessoas} ${d.pessoas === 1 ? "pessoa" : "pessoas"} no ${d.restaurante} está pronta. ` +
    `Você tem ${minutos} ${minutos === 1 ? "minuto" : "minutos"} para chegar à recepção. Está vindo ou quer desistir? Responda aqui: ${d.link}`
  );
}

/** Valida o formulário de configurações do dono. */
export function lerConfigFila(campos: Record<string, string>) {
  const numeros = [
    ["prazo_min", "O prazo para chegar", 1, 60],
    ["extra_min", "O tempo extra", 1, 30],
    ["ausencias_limite", "O número de ausências", 1, 10],
    ["max_pessoas", "O máximo de pessoas", 1, 50],
  ] as const;
  const lidos = {} as Record<(typeof numeros)[number][0], number>;
  for (const [campo, rotulo, min, max] of numeros) {
    const n = Number((campos[campo] ?? "").trim());
    if (!Number.isInteger(n) || n < min || n > max) return { erro: `${rotulo} vai de ${min} a ${max}.` } as const;
    lidos[campo] = n;
  }
  const marcado = (k: string) => campos[k] === "on";
  return {
    dados: { ...lidos, exigir_codigo: marcado("exigir_codigo"), canal_app: marcado("canal_app"), canal_whatsapp_manual: marcado("canal_whatsapp_manual") },
  } as const;
}
