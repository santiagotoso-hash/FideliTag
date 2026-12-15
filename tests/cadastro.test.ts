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

import { gruposDuplicados, type Candidato } from "../src/lib/duplicados.ts";

const cand = (id: string, nome: string, mes: number | null, dia: number | null, carimbos = 0, visitas = 0, criado = "2026-12-10"): Candidato => ({
  id, nome, whatsapp: "55" + id, aniversario_dia: dia, aniversario_mes: mes, visitas, carimbos_total: carimbos, criado_em: criado,
});

test("duplicados: mesmo primeiro nome e aniversário; sugere ficar com quem tem mais carimbos", () => {
  const g = gruposDuplicados([
    cand("1", "Santiago Toso", 4, 30, 0, 0, "2026-12-10"),
    cand("2", "santiago toso", 4, 30, 3, 5, "2026-12-15"),
    cand("3", "Javier Rozas", 8, 7),
    cand("4", "Santiago Souza", 5, 1),
  ]);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].map((c) => c.id), ["2", "1"]);
});

test("duplicados: sem aniversário ou com aniversário diferente não agrupa", () => {
  assert.deepEqual(gruposDuplicados([cand("1", "Ana", null, null), cand("2", "Ana", null, null), cand("3", "Ana", 3, 5), cand("4", "Ana", 3, 6)]), []);
});

test("duplicados: empate em carimbos e visitas fica com o mais antigo", () => {
  const g = gruposDuplicados([cand("1", "Ana", 3, 5, 1, 1, "2026-12-15"), cand("2", "Ana", 3, 5, 1, 1, "2026-12-10")]);
  assert.deepEqual(g[0].map((c) => c.id), ["2", "1"]);
});
