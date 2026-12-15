import { test } from "node:test";
import assert from "node:assert/strict";
import { mesmoPrimeiroNome } from "../src/lib/cadastro.ts";

test("mesmo primeiro nome ignora acento, maiúscula e espaço", () => {
  assert.equal(mesmoPrimeiroNome("Santiago Toso", "santiago  TOSO"), true);
  assert.equal(mesmoPrimeiroNome("Ângela Lima", "angela"), true);
  assert.equal(mesmoPrimeiroNome("José", "Jose Carlos"), true);
});

test("nomes diferentes ou curtos demais não contam", () => {
  assert.equal(mesmoPrimeiroNome("Santiago", "Javier"), false);
  assert.equal(mesmoPrimeiroNome("A", "A"), false);
  assert.equal(mesmoPrimeiroNome("", ""), false);
});
