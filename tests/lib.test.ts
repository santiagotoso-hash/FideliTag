import { test } from "node:test";
import assert from "node:assert/strict";
import { lerAniversario, mascararWhatsApp, normalizarWhatsApp } from "../src/lib/cadastro.ts";
import { lerParametros } from "../src/lib/toque.ts";

const ler = (q: string) => lerParametros(new URLSearchParams(q));

test("parâmetros da tag nos dois formatos", () => {
  const esperado = { uid: "04A1B2C3D4E5F0", contador: 31 };
  assert.deepEqual(ler("u=04a1b2c3d4e5f0&c=00001F"), esperado);
  assert.deepEqual(ler("m=04A1B2C3D4E5F0x00001F"), esperado);
});

test("parâmetros ausentes ou malformados", () => {
  assert.equal(ler(""), null);
  assert.equal(ler("u=04A1B2C3D4E5F0"), null);
  assert.equal(ler("u=123&c=000001"), null);
  assert.equal(ler("u=04A1B2C3D4E5F0&c=FFFFFFFF"), null);
});

test("WhatsApp brasileiro", () => {
  assert.equal(normalizarWhatsApp("(11) 99999-9999"), "5511999999999");
  assert.equal(normalizarWhatsApp("+55 55 99999-9999"), "5555999999999");
  assert.equal(normalizarWhatsApp("(55) 3222-1234"), "555532221234"); // DDD 55, fixo
  assert.equal(normalizarWhatsApp("(11) 3333-4444"), "551133334444");
  assert.equal(normalizarWhatsApp("(20) 99999-9999"), null); // DDD não existe
  assert.equal(normalizarWhatsApp("(11) 89999-9999"), null); // celular sem o 9
  assert.equal(normalizarWhatsApp("99999-9999"), null);
});

test("máscara tira o +55 do preenchimento automático", () => {
  assert.equal(mascararWhatsApp("+5511999999999"), "(11) 99999-9999");
});

test("aniversário", () => {
  assert.equal(lerAniversario("", ""), null);
  assert.deepEqual(lerAniversario("29", "2"), { dia: 29, mes: 2 });
  assert.equal(lerAniversario("31", "4"), "invalido");
  assert.equal(lerAniversario("10", ""), "invalido");
});
