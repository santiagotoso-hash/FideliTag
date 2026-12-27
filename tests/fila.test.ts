import { test } from "node:test";
import assert from "node:assert/strict";
import { lerConfigFila, lerEntrada, mensagemFila } from "../src/lib/fila.ts";

test("entrada pelo QR exige nome, WhatsApp e pessoas", () => {
  assert.deepEqual(lerEntrada({ nome: " Ana  Lima ", whatsapp: "(11) 99999-9999", pessoas: "4", dia: "5", mes: "3" }, "qr"), {
    dados: { nome: "Ana Lima", whatsapp: "5511999999999", pessoas: 4, dia: 5, mes: 3 },
  });
  assert.ok("erro" in lerEntrada({ nome: "Ana", pessoas: "2" }, "qr"));
  assert.ok("erro" in lerEntrada({ nome: "Ana", whatsapp: "(11) 99999-9999", pessoas: "0" }, "qr"));
});

test("pelo QR o aniversário é obrigatório", () => {
  const r = lerEntrada({ nome: "Ana", whatsapp: "(11) 99999-9999", pessoas: "2" }, "qr");
  assert.equal("campo" in r && r.campo, "aniversario");
});

test("cadastro manual aceita ficar sem WhatsApp, mas não com um errado", () => {
  assert.deepEqual(lerEntrada({ nome: "Bia", pessoas: "2" }, "manual"), { dados: { nome: "Bia", whatsapp: null, pessoas: 2 } });
  assert.ok("erro" in lerEntrada({ nome: "Bia", whatsapp: "123", pessoas: "2" }, "manual"));
});

test("mensagem do WhatsApp usa o tempo que resta", () => {
  const m = mensagemFila({ nome: "Ana", pessoas: 4, restaurante: "7 Pizzas", restanteMs: 3 * 60_000 + 1, link: "https://x/y" });
  assert.equal(m, "Oi, Ana! Sua mesa para 4 pessoas no 7 Pizzas está pronta. Você tem 4 minutos para chegar à recepção. Está vindo ou quer desistir? Responda aqui: https://x/y");
  assert.match(mensagemFila({ nome: "Bia", pessoas: 1, restaurante: "R", restanteMs: 10_000, link: "l" }), /1 pessoa .*1 minuto /);
});

test("configurações da fila têm limites; a API oficial não se liga pelo formulário", () => {
  const base = { prazo_min: "5", extra_min: "3", ausencias_limite: "2", max_pessoas: "20", canal_app: "on", canal_whatsapp_api: "on" };
  assert.deepEqual(lerConfigFila(base), {
    dados: { prazo_min: 5, extra_min: 3, ausencias_limite: 2, max_pessoas: 20, exigir_codigo: false, canal_app: true, canal_whatsapp_manual: false },
  });
  assert.ok("erro" in lerConfigFila({ ...base, prazo_min: "0" }));
  assert.ok("erro" in lerConfigFila({ ...base, max_pessoas: "abc" }));
});
