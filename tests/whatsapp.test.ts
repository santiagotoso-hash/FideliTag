import { test } from "node:test";
import assert from "node:assert/strict";
import { cifrar, decifrar, enviarMensagem, montarMeta, montarZapi, preencher, type Credenciais, type Mensagem } from "../src/lib/whatsapp.ts";

process.env.WHATSAPP_CHAVE = Buffer.alloc(32, 7).toString("base64");

const zapi: Credenciais = { provedor: "zapi", zapi: { instanceId: "INST123", token: "TOKEN-SECRETO", clientToken: "CLI-SECRETO" } };
const meta: Credenciais = {
  provedor: "meta",
  meta: { phoneNumberId: "123456789", accessToken: "EAAB-segredo-longo", idioma: "pt_BR", modelos: { promocao: "promo_v1", aniversario: "", premio: "premio_v1" } },
};
const msg = (extra: Partial<Mensagem> = {}): Mensagem => ({
  tipo: "premio",
  telefone: "5571999991778",
  texto: "Oi Ana",
  valores: { nome: "Ana", restaurante: "Bar", codigo: "1234", premio: "Chope" },
  ...extra,
});

test("cifrar e decifrar devolve o mesmo e não deixa a chave à vista", () => {
  const c = cifrar(zapi);
  assert.deepEqual(decifrar(c), zapi);
  assert.ok(!c.includes("TOKEN-SECRETO"));
  assert.notEqual(cifrar(zapi), c); // IV novo a cada vez
});

test("texto adulterado ou chave errada não decifra", () => {
  const c = cifrar(zapi);
  const partes = c.split(".");
  partes[2] = Buffer.from("outro conteudo").toString("base64");
  assert.throws(() => decifrar(partes.join(".")));
  process.env.WHATSAPP_CHAVE = Buffer.alloc(32, 9).toString("base64");
  assert.throws(() => decifrar(c));
  process.env.WHATSAPP_CHAVE = Buffer.alloc(32, 7).toString("base64");
  process.env.WHATSAPP_CHAVE = "curta";
  assert.throws(() => cifrar(zapi));
  process.env.WHATSAPP_CHAVE = Buffer.alloc(32, 7).toString("base64");
});

test("preencher troca as variáveis conhecidas e deixa as outras", () => {
  assert.equal(preencher("Oi {nome}, {codigo} {x}", { nome: "Ana", codigo: "12" }), "Oi Ana, 12 {x}");
});

test("Z-API: texto, ou imagem com legenda na promoção", () => {
  if (zapi.provedor !== "zapi") throw new Error();
  const t = montarZapi(zapi.zapi, msg());
  assert.equal(t.url, "https://api.z-api.io/instances/INST123/token/TOKEN-SECRETO/send-text");
  assert.deepEqual(JSON.parse(String(t.init.body)), { phone: "5571999991778", message: "Oi Ana" });
  assert.equal((t.init.headers as Record<string, string>)["Client-Token"], "CLI-SECRETO");
  const i = montarZapi(zapi.zapi, msg({ tipo: "promocao", imagem: "https://x/y.jpg" }));
  assert.ok(i.url.endsWith("/send-image"));
  assert.deepEqual(JSON.parse(String(i.init.body)), { phone: "5571999991778", image: "https://x/y.jpg", caption: "Oi Ana" });
});

test("Meta: modelo com as variáveis na ordem certa", () => {
  if (meta.provedor !== "meta") throw new Error();
  const p = montarMeta(meta.meta, msg());
  assert.equal(p.url, "https://graph.facebook.com/v21.0/123456789/messages");
  const corpo = JSON.parse(String(p.init.body));
  assert.equal(corpo.template.name, "premio_v1");
  assert.deepEqual(
    corpo.template.components[0].parameters.map((x: { text: string }) => x.text),
    ["Ana", "Bar", "1234", "Chope"],
  );
  assert.equal((p.init.headers as Record<string, string>).Authorization, "Bearer EAAB-segredo-longo");
});

test("enviar: sucesso, recusa e falha de rede, sem vazar a chave", async () => {
  const ok = await enviarMensagem(zapi, msg(), async () => new Response("{}", { status: 200 }));
  assert.deepEqual(ok, { ok: true });
  const recusada = await enviarMensagem(zapi, msg(), async () => new Response(JSON.stringify({ error: "Client-Token inválido" }), { status: 401 }));
  assert.equal(recusada.ok, false);
  const queda = await enviarMensagem(zapi, msg(), async () => {
    throw new Error("falhou TOKEN-SECRETO");
  });
  assert.equal(queda.ok, false);
  for (const r of [recusada, queda]) if (!r.ok) assert.ok(!r.erro.includes("SECRETO"));
});

test("Meta sem modelo configurado não tenta enviar", async () => {
  let chamou = false;
  const r = await enviarMensagem(meta, msg({ tipo: "aniversario" }), async () => {
    chamou = true;
    return new Response("{}");
  });
  assert.equal(chamou, false);
  assert.equal(r.ok, false);
});
