import "server-only";
import { db } from "./supabase";
import { urlImagem } from "./imagem";
import { todas } from "./painel-dados";
import {
  cifrar,
  decifrar,
  enviarMensagem,
  MODELOS_PADRAO,
  preencher,
  type Credenciais,
  type Mensagem,
  type Provedor,
  type TipoMensagem,
} from "./whatsapp";

type LinhaConfig = {
  estabelecimento_id: string;
  provedor: Provedor;
  credenciais: string;
  ativo: boolean;
  envia_promocoes: boolean;
  envia_aniversario: boolean;
  envia_premio: boolean;
  msg_aniversario: string | null;
  msg_premio: string | null;
};
export type Config = Omit<LinhaConfig, "credenciais"> & { cred: Credenciais };
export type Feedback = { erro?: string; ok?: string } | null;

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const texto = (form: FormData, nome: string) => String(form.get(nome) ?? "").trim();

async function linha(estId: string): Promise<LinhaConfig | null> {
  const { data, error } = await db().from("whatsapp_config").select("*").eq("estabelecimento_id", estId).maybeSingle();
  if (error) throw error;
  return data as LinhaConfig | null;
}

/** Config já decifrada, só para uso no servidor. Devolve null se não existe ou se não dá para decifrar. */
export async function lerConfig(estId: string): Promise<Config | null> {
  const l = await linha(estId);
  if (!l) return null;
  try {
    const { credenciais, ...resto } = l;
    return { ...resto, cred: decifrar(credenciais) };
  } catch (e) {
    console.error("whatsapp: não deu para decifrar as credenciais:", (e as Error).message);
    return null;
  }
}

/** O que a tela pode saber: nunca as chaves, só se elas existem. */
export type EstadoWhatsapp = {
  provedor: Provedor;
  ativo: boolean;
  enviaPromocoes: boolean;
  enviaAniversario: boolean;
  enviaPremio: boolean;
  msgAniversario: string;
  msgPremio: string;
  zapi: { instanceId: string; temToken: boolean; temClientToken: boolean };
  meta: { phoneNumberId: string; temToken: boolean; idioma: string; modelos: Record<TipoMensagem, string> };
};

export async function estadoPublico(estId: string): Promise<EstadoWhatsapp | null> {
  const c = await lerConfig(estId);
  if (!c) return null;
  const z = c.cred.provedor === "zapi" ? c.cred.zapi : null;
  const m = c.cred.provedor === "meta" ? c.cred.meta : null;
  return {
    provedor: c.provedor,
    ativo: c.ativo,
    enviaPromocoes: c.envia_promocoes,
    enviaAniversario: c.envia_aniversario,
    enviaPremio: c.envia_premio,
    msgAniversario: c.msg_aniversario ?? "",
    msgPremio: c.msg_premio ?? "",
    zapi: { instanceId: z?.instanceId ?? "", temToken: !!z?.token, temClientToken: !!z?.clientToken },
    meta: {
      phoneNumberId: m?.phoneNumberId ?? "",
      temToken: !!m?.accessToken,
      idioma: m?.idioma ?? "pt_BR",
      modelos: m?.modelos ?? { promocao: "", aniversario: "", premio: "" },
    },
  };
}

/** Lê o formulário de configuração. Chave em branco = mantém a que já estava (se for do mesmo provedor). */
export async function gravarConfig(estId: string, form: FormData): Promise<Feedback> {
  const provedor = texto(form, "provedor") as Provedor;
  if (provedor !== "zapi" && provedor !== "meta") return { erro: "Escolha o serviço: Z-API ou API oficial da Meta." };
  const antiga = await lerConfig(estId);
  const mesma = antiga?.cred.provedor === provedor ? antiga.cred : null;

  let cred: Credenciais;
  if (provedor === "zapi") {
    const antes = mesma?.provedor === "zapi" ? mesma.zapi : null;
    const instanceId = texto(form, "zapi_instancia");
    const token = texto(form, "zapi_token") || antes?.token || "";
    const clientToken = form.has("zapi_client_token") && texto(form, "zapi_client_token") ? texto(form, "zapi_client_token") : (antes?.clientToken ?? "");
    if (!/^[\w-]{4,80}$/.test(instanceId)) return { erro: "Informe o ID da instância da Z-API." };
    if (!/^[\w-]{4,200}$/.test(token)) return { erro: "Informe o token da instância da Z-API." };
    if (clientToken.length > 200) return { erro: "O Client-Token está longo demais." };
    cred = { provedor, zapi: { instanceId, token, ...(clientToken && { clientToken }) } };
  } else {
    const antes = mesma?.provedor === "meta" ? mesma.meta : null;
    const phoneNumberId = texto(form, "meta_numero_id");
    const accessToken = texto(form, "meta_token") || antes?.accessToken || "";
    const idioma = texto(form, "meta_idioma") || "pt_BR";
    const modelos = {
      promocao: texto(form, "meta_modelo_promocao"),
      aniversario: texto(form, "meta_modelo_aniversario"),
      premio: texto(form, "meta_modelo_premio"),
    };
    if (!/^\d{5,30}$/.test(phoneNumberId)) return { erro: "Informe o ID do número de telefone (só números), que aparece na Meta." };
    if (!/^\S{10,700}$/.test(accessToken)) return { erro: "Informe o token de acesso da Meta." };
    if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(idioma)) return { erro: "Idioma no formato pt_BR." };
    for (const nome of Object.values(modelos)) if (nome && !/^[a-z0-9_]{1,512}$/.test(nome)) return { erro: "Nome de modelo: só letras minúsculas, números e _ (como está na Meta)." };
    cred = { provedor, meta: { phoneNumberId, accessToken, idioma, modelos } };
  }

  const msgAniversario = texto(form, "msg_aniversario");
  const msgPremio = texto(form, "msg_premio");
  if (msgAniversario.length > 1000 || msgPremio.length > 1000) return { erro: "As mensagens passam de 1000 letras." };

  let credenciais: string;
  try {
    credenciais = cifrar(cred);
  } catch (e) {
    console.error("whatsapp:", (e as Error).message);
    return { erro: "O servidor ainda não está pronto para guardar chaves (falta WHATSAPP_CHAVE). Avise a LitoCode." };
  }
  const { error } = await db()
    .from("whatsapp_config")
    .upsert({
      estabelecimento_id: estId,
      provedor,
      credenciais,
      ativo: form.get("ativo") === "1",
      envia_promocoes: form.get("envia_promocoes") === "1",
      envia_aniversario: form.get("envia_aniversario") === "1",
      envia_premio: form.get("envia_premio") === "1",
      msg_aniversario: msgAniversario || null,
      msg_premio: msgPremio || null,
      atualizado_em: new Date().toISOString(),
    });
  if (error) {
    console.error("gravarConfig:", error.code, error.message);
    return { erro: "Não deu para salvar agora. Tente de novo." };
  }
  return { ok: "Configuração salva. Use “Enviar mensagem de teste” para conferir a chave." };
}

export function telefoneBr(bruto: string): string | null {
  const d = bruto.replace(/\D/g, "");
  if (/^\d{10,11}$/.test(d)) return `55${d}`;
  return /^55\d{10,11}$/.test(d) ? d : null;
}

/** Manda uma mensagem simples para um número, só para o dono ver se a chave funciona. Não grava registro. */
export async function enviarTeste(estId: string, telefoneBruto: string): Promise<Feedback> {
  const c = await lerConfig(estId);
  if (!c) return { erro: "Salve a configuração antes de testar." };
  const telefone = telefoneBr(telefoneBruto);
  if (!telefone) return { erro: "Informe o WhatsApp com DDD, por exemplo 71 99999-0000." };
  const { data: bar } = await db().from("estabelecimentos").select("nome, premio").eq("id", estId).single();
  const valores = { nome: "Teste", restaurante: bar?.nome ?? "", codigo: "0000", premio: bar?.premio ?? "", mensagem: "Mensagem de teste.", link: "" };
  const m: Mensagem = { tipo: "aniversario", telefone, texto: preencher(c.msg_aniversario || MODELOS_PADRAO.aniversario, valores), valores };
  const r = await enviarMensagem(c.cred, m);
  if (!r.ok) return { erro: r.erro };
  return { ok: "Mensagem de teste enviada. Confira no celular." };
}

// ---- Registro de envios (evita mandar duas vezes) ----

type Marca = { estId: string; clienteId: string; tipo: TipoMensagem; ref: string };

/** Garante que só uma execução envia esta mensagem. Devolve o id do registro, ou null se já foi (ou está sendo) enviada. */
async function reservar(m: Marca): Promise<string | null> {
  const banco = db();
  const novo = await banco
    .from("whatsapp_envios")
    .insert({ estabelecimento_id: m.estId, cliente_id: m.clienteId, tipo: m.tipo, ref: m.ref, status: "enviando" })
    .select("id")
    .single();
  if (!novo.error) return novo.data.id;
  if (novo.error.code !== "23505") throw novo.error;
  // Já existe: só tenta de novo se deu erro, ou se ficou "enviando" há muito tempo (a execução anterior caiu).
  const parado = new Date(Date.now() - 10 * 60_000).toISOString();
  const rec = await banco
    .from("whatsapp_envios")
    .update({ status: "enviando", erro: null, criado_em: new Date().toISOString() })
    .eq("cliente_id", m.clienteId)
    .eq("tipo", m.tipo)
    .eq("ref", m.ref)
    .or(`status.eq.erro,and(status.eq.enviando,criado_em.lt.${parado})`)
    .select("id");
  if (rec.error) throw rec.error;
  return rec.data[0]?.id ?? null;
}

async function concluir(id: string, r: { ok: true } | { ok: false; erro: string }) {
  const { error } = await db()
    .from("whatsapp_envios")
    .update(r.ok ? { status: "enviado", erro: null } : { status: "erro", erro: r.erro })
    .eq("id", id);
  if (error) console.error("whatsapp_envios:", error.code, error.message);
}

async function enviarRegistrado(c: Config, marca: Marca, mensagem: Mensagem) {
  const id = await reservar(marca);
  if (!id) return null;
  const r = await enviarMensagem(c.cred, mensagem);
  await concluir(id, r);
  return r;
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

// ---- Promoção ----

export type SaidaPromocao = { erro?: string; enviados: number; falhas: number; restantes: number; motivo?: string };

/** Envia a promoção para quem aceitou e ainda não recebeu, em lotes (a função do servidor tem tempo limitado). */
export async function enviarPromocao(estId: string, promocaoId: string, endereco: string, limite = 20): Promise<SaidaPromocao> {
  const vazio = { enviados: 0, falhas: 0, restantes: 0 };
  const c = await lerConfig(estId);
  if (!c || !c.ativo || !c.envia_promocoes) return { ...vazio, erro: "O envio automático de promoções não está ligado." };
  const banco = db();
  const { data: promo } = await banco.from("promocoes").select("id, titulo, mensagem, imagem_path").eq("id", promocaoId).eq("estabelecimento_id", estId).maybeSingle();
  if (!promo) return { ...vazio, erro: "Promoção não encontrada." };

  const [aceitaram, feitos, abertos] = await Promise.all([
    todas<{ id: string; nome: string; whatsapp: string }>((de, ate) =>
      banco.from("clientes").select("id, nome, whatsapp").eq("estabelecimento_id", estId).eq("aceita_promocoes", true).order("id").range(de, ate),
    ),
    todas<{ cliente_id: string }>((de, ate) =>
      banco.from("whatsapp_envios").select("cliente_id").eq("tipo", "promocao").eq("ref", promocaoId).eq("status", "enviado").order("cliente_id").range(de, ate),
    ),
    todas<{ cliente_id: string }>((de, ate) =>
      banco.from("promocao_envios").select("cliente_id").eq("promocao_id", promocaoId).order("cliente_id").range(de, ate),
    ),
  ]);
  const jaForam = new Set([...feitos, ...abertos].map((e) => e.cliente_id));
  const pendentes = aceitaram.filter((cl) => !jaForam.has(cl.id));
  const lote = pendentes.slice(0, limite);

  let enviados = 0;
  let falhas = 0;
  let motivo: string | undefined;
  for (const [i, cl] of lote.entries()) {
    if (i > 0) await pausa(1000); // não despejar tudo de uma vez: o WhatsApp bloqueia números que disparam em rajada
    const valores = { nome: primeiroNome(cl.nome), titulo: promo.titulo ? `*${promo.titulo}*\n` : "", mensagem: promo.mensagem, link: endereco };
    const r = await enviarRegistrado(
      c,
      { estId, clienteId: cl.id, tipo: "promocao", ref: promocaoId },
      { tipo: "promocao", telefone: cl.whatsapp, texto: preencher(MODELOS_PADRAO.promocao, valores), valores, imagem: urlImagem(promo.imagem_path) },
    );
    if (!r) continue;
    if (r.ok) {
      enviados++;
      await banco.from("promocao_envios").upsert({ promocao_id: promocaoId, cliente_id: cl.id });
    } else {
      falhas++;
      motivo ??= r.erro;
      // Chave recusada: não adianta insistir nos próximos.
      if (/recusou a chave|modelo/i.test(r.erro)) break;
    }
  }
  return { enviados, falhas, restantes: Math.max(0, pendentes.length - enviados), motivo };
}

// ---- Prêmio (cartela completa) ----

/** Chamar depois que um carimbo for aprovado. Barato quando o restaurante não usa WhatsApp. Nunca lança. */
export async function avisarPremio(clienteId: string): Promise<void> {
  try {
    const banco = db();
    const { data: cl } = await banco.from("clientes").select("estabelecimento_id, nome, whatsapp").eq("id", clienteId).maybeSingle();
    if (!cl) return;
    const c = await lerConfig(cl.estabelecimento_id);
    if (!c || !c.ativo || !c.envia_premio) return;
    const { data: bar } = await banco.from("estabelecimentos").select("nome, premio, meta_fidelidade").eq("id", cl.estabelecimento_id).single();
    if (!bar) return;
    const { data: noCartao } = await banco.rpc("carimbos_no_cartao", { p_cliente: clienteId });
    if (((noCartao as number | null) ?? 0) < bar.meta_fidelidade) return;
    const { data: codigo } = await banco.rpc("codigo_do_premio", { p_cliente: clienteId });
    if (!codigo) return;
    // Uma mensagem por cartela: a referência é o último resgate (ou "primeira").
    const { data: ultimo } = await banco.from("resgates").select("criado_em").eq("cliente_id", clienteId).order("criado_em", { ascending: false }).limit(1).maybeSingle();
    const valores = { nome: primeiroNome(cl.nome), restaurante: bar.nome, codigo: String(codigo), premio: bar.premio?.trim() || "um brinde", mensagem: "", link: "" };
    await enviarRegistrado(
      c,
      { estId: cl.estabelecimento_id, clienteId, tipo: "premio", ref: ultimo?.criado_em ?? "primeira" },
      { tipo: "premio", telefone: cl.whatsapp, texto: preencher(c.msg_premio || MODELOS_PADRAO.premio, valores), valores },
    );
  } catch (e) {
    console.error("avisarPremio:", (e as Error).message);
  }
}

// ---- Aniversário (rodado uma vez por dia) ----

export async function enviarAniversarios(agora = new Date()): Promise<{ enviados: number; falhas: number }> {
  const banco = db();
  const [ano, mes, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora).split("-").map(Number);
  const { data: configs, error } = await banco.from("whatsapp_config").select("estabelecimento_id").eq("ativo", true).eq("envia_aniversario", true);
  if (error) throw error;
  let enviados = 0;
  let falhas = 0;
  for (const { estabelecimento_id: estId } of configs) {
    const { data: bar } = await banco.from("estabelecimentos").select("nome, ativo").eq("id", estId).maybeSingle();
    const c = await lerConfig(estId);
    if (!bar?.ativo || !c) continue;
    const { data: clientes, error: erroClientes } = await banco
      .from("clientes")
      .select("id, nome, whatsapp")
      .eq("estabelecimento_id", estId)
      .eq("aceita_promocoes", true)
      .eq("aniversario_dia", dia)
      .eq("aniversario_mes", mes);
    if (erroClientes) throw erroClientes;
    for (const [i, cl] of clientes.entries()) {
      if (i > 0) await pausa(1000);
      const valores = { nome: primeiroNome(cl.nome), restaurante: bar.nome, codigo: "", premio: "", mensagem: "", link: "" };
      const r = await enviarRegistrado(
        c,
        { estId, clienteId: cl.id, tipo: "aniversario", ref: String(ano) },
        { tipo: "aniversario", telefone: cl.whatsapp, texto: preencher(c.msg_aniversario || MODELOS_PADRAO.aniversario, valores), valores },
      );
      if (!r) continue;
      if (r.ok) enviados++;
      else falhas++;
    }
  }
  return { enviados, falhas };
}
