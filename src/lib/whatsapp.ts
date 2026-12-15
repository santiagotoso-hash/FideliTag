// Parte pura do envio por API de WhatsApp (sem banco): cifragem das credenciais, montagem do pedido de cada provedor e preenchimento
// dos textos. O banco e as regras de quem recebe o quê ficam em whatsapp-envios.ts.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type Provedor = "zapi" | "meta";
export type TipoMensagem = "promocao" | "aniversario" | "premio";

export type CredZapi = { instanceId: string; token: string; clientToken?: string };
export type CredMeta = {
  phoneNumberId: string;
  accessToken: string;
  idioma: string;
  modelos: Record<TipoMensagem, string>;
};
export type Credenciais = { provedor: "zapi"; zapi: CredZapi } | { provedor: "meta"; meta: CredMeta };

export const MODELOS_PADRAO = {
  promocao: "Olá, {nome}! {titulo}{mensagem}\n{link}\n\nPara não receber mais, responda SAIR.",
  aniversario: "Parabéns, {nome}! 🎉 O {restaurante} deseja um feliz aniversário. Venha comemorar com a gente!\n\nPara não receber mais, responda SAIR.",
  premio: "{nome}, você completou o cartão fidelidade do {restaurante}! 🎁 Seu prêmio: {premio}.\nMostre o código {codigo} ao garçom para resgatar.",
} as const;

/** Variáveis que cada mensagem recebe. Na API da Meta vão, nesta ordem, como {{1}}, {{2}}… do modelo aprovado. */
export const VARIAVEIS: Record<TipoMensagem, string[]> = {
  promocao: ["nome", "mensagem", "link"],
  aniversario: ["nome", "restaurante"],
  premio: ["nome", "restaurante", "codigo", "premio"],
};

export function preencher(modelo: string, valores: Record<string, string>): string {
  return modelo.replace(/\{(\w+)\}/g, (inteiro, chave: string) => (chave in valores ? valores[chave] : inteiro));
}

// ---- Cifragem (AES-256-GCM). A chave vem de WHATSAPP_CHAVE: 32 bytes em base64. ----

function chaveDeCifragem(): Buffer {
  const bruta = process.env.WHATSAPP_CHAVE ?? "";
  const chave = Buffer.from(bruta, "base64");
  if (chave.length !== 32) throw new Error("Defina WHATSAPP_CHAVE com 32 bytes em base64 (veja .env.example).");
  return chave;
}

export function cifrar(c: Credenciais): string {
  const iv = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chaveDeCifragem(), iv);
  const dados = Buffer.concat([cifra.update(JSON.stringify(c), "utf8"), cifra.final()]);
  return [iv, cifra.getAuthTag(), dados].map((b) => b.toString("base64")).join(".");
}

export function decifrar(texto: string): Credenciais {
  const [iv, etiqueta, dados] = texto.split(".").map((p) => Buffer.from(p, "base64"));
  const decifra = createDecipheriv("aes-256-gcm", chaveDeCifragem(), iv);
  decifra.setAuthTag(etiqueta);
  return JSON.parse(Buffer.concat([decifra.update(dados), decifra.final()]).toString("utf8")) as Credenciais;
}

// ---- Montagem dos pedidos ----

export type Mensagem = {
  tipo: TipoMensagem;
  telefone: string; // só dígitos, com 55
  texto: string; // já preenchido (Z-API)
  valores: Record<string, string>; // para os modelos da Meta
  imagem?: string | null; // URL pública (promoção)
};
export type Pedido = { url: string; init: RequestInit };

export function montarZapi(c: CredZapi, m: Mensagem): Pedido {
  const base = `${process.env.ZAPI_URL_BASE ?? "https://api.z-api.io"}/instances/${encodeURIComponent(c.instanceId)}/token/${encodeURIComponent(c.token)}`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (c.clientToken) headers["Client-Token"] = c.clientToken;
  const comImagem = m.tipo === "promocao" && m.imagem;
  return {
    url: `${base}/${comImagem ? "send-image" : "send-text"}`,
    init: {
      method: "POST",
      headers,
      body: JSON.stringify(comImagem ? { phone: m.telefone, image: m.imagem, caption: m.texto } : { phone: m.telefone, message: m.texto }),
    },
  };
}

export function montarMeta(c: CredMeta, m: Mensagem): Pedido {
  const parametros = VARIAVEIS[m.tipo].map((v) => ({ type: "text", text: (m.valores[v] ?? "").replace(/\s+/g, " ").trim() || "-" }));
  return {
    url: `https://graph.facebook.com/v21.0/${encodeURIComponent(c.phoneNumberId)}/messages`,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.accessToken}` },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: m.telefone,
        type: "template",
        template: { name: c.modelos[m.tipo], language: { code: c.idioma }, components: [{ type: "body", parameters: parametros }] },
      }),
    },
  };
}

export type Resultado = { ok: true } | { ok: false; erro: string };

/** Envia uma mensagem. Nunca lança e nunca devolve a chave: o erro é uma frase curta para mostrar ao dono. */
export async function enviarMensagem(c: Credenciais, m: Mensagem, buscar: typeof fetch = fetch): Promise<Resultado> {
  if (c.provedor === "meta" && !c.meta.modelos[m.tipo]) return { ok: false, erro: "Falta o nome do modelo aprovado na Meta para esta mensagem." };
  const pedido = c.provedor === "zapi" ? montarZapi(c.zapi, m) : montarMeta(c.meta, m);
  try {
    const resposta = await buscar(pedido.url, { ...pedido.init, signal: AbortSignal.timeout(15000) });
    if (resposta.ok) return { ok: true };
    return { ok: false, erro: await motivo(resposta) };
  } catch {
    return { ok: false, erro: "Não deu para falar com o serviço de WhatsApp (sem resposta)." };
  }
}

async function motivo(resposta: Response): Promise<string> {
  let detalhe = "";
  try {
    const corpo = (await resposta.json()) as { error?: string | { message?: string }; message?: string };
    const bruto = typeof corpo.error === "string" ? corpo.error : (corpo.error?.message ?? corpo.message ?? "");
    detalhe = String(bruto).slice(0, 160);
  } catch {
    // corpo sem JSON
  }
  if (resposta.status === 401 || resposta.status === 403) return "O serviço recusou a chave (confira se está correta e ativa).";
  return `O serviço recusou o envio (código ${resposta.status})${detalhe ? `: ${detalhe}` : "."}`;
}
