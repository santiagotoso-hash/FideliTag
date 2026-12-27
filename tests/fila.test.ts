import { test } from "node:test";
import assert from "node:assert/strict";
import { lerEntrada } from "../src/lib/fila.ts";

test("entrada pelo QR exige nome, WhatsApp e pessoas", () => {
  assert.deepEqual(lerEntrada({ nome: " Ana  Lima ", whatsapp: "(11) 99999-9999", pessoas: "4" }, "qr"), {
    dados: { nome: "Ana Lima", whatsapp: "5511999999999", pessoas: 4 },
  });
  assert.ok("erro" in lerEntrada({ nome: "Ana", pessoas: "2" }, "qr"));
  assert.ok("erro" in lerEntrada({ nome: "Ana", whatsapp: "(11) 99999-9999", pessoas: "0" }, "qr"));
});

test("cadastro manual aceita ficar sem WhatsApp, mas não com um errado", () => {
  assert.deepEqual(lerEntrada({ nome: "Bia", pessoas: "2" }, "manual"), { dados: { nome: "Bia", whatsapp: null, pessoas: 2 } });
  assert.ok("erro" in lerEntrada({ nome: "Bia", whatsapp: "123", pessoas: "2" }, "manual"));
});
