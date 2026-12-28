import { test } from "node:test";
import assert from "node:assert/strict";
import { aniversariantes, csv, hojeEmSaoPaulo, lerAjustes } from "../src/lib/painel.ts";

const nasc = (aniversario_dia: number, aniversario_mes: number) => ({ aniversario_dia, aniversario_mes });

test("aniversariantes atravessam a virada do ano", () => {
  const r = aniversariantes([nasc(2, 1), nasc(30, 12), nasc(10, 1)], { ano: 2026, mes: 12, dia: 28 });
  assert.deepEqual(r.map((c) => [c.aniversario_dia, c.daqui]), [[30, 2], [2, 5]]);
});

test("29/02 aparece em ano comum", () => {
  assert.equal(aniversariantes([nasc(29, 2)], { ano: 2027, mes: 2, dia: 27 }).length, 1);
  assert.equal(aniversariantes([nasc(29, 2)], { ano: 2028, mes: 2, dia: 29 })[0].daqui, 0);
});

test("o dia é o de Brasília", () => {
  assert.deepEqual(hojeEmSaoPaulo(new Date("2026-03-10T01:00:00Z")), { ano: 2026, mes: 3, dia: 9 });
});

test("CSV não deixa nome virar fórmula", () => {
  assert.equal(csv([["=1+1", 'a;"b"']]), "﻿'=1+1;\"a;\"\"b\"\"\"\r\n");
});

const base = {
  nome: "Bar",
  slogan: "",
  instagram: "https://instagram.com/meubar/",
  whatsapp: "(11) 99999-9999",
  link_avaliacao: "",
  link_cardapio: "",
  meta_fidelidade: "10",
  premio: "um chope",
  cardapio: JSON.stringify([{ cat: "Chope", itens: [["Pilsen", "300 ml", "12,5"]] }]),
};

test("ajustes válidos são normalizados", () => {
  const r = lerAjustes(base);
  assert.ok("dados" in r);
  assert.equal(r.dados.instagram, "meubar");
  assert.equal(r.dados.whatsapp, "5511999999999");
  assert.deepEqual(r.dados.cardapio[0].itens[0], ["Pilsen", "300 ml", 12.5]);
});

test("link do cardápio online é opcional e só https", () => {
  const vazio = lerAjustes(base);
  assert.ok("dados" in vazio);
  assert.equal(vazio.dados.link_cardapio, null);
  const r = lerAjustes({ ...base, link_cardapio: " HTTPS://cardapio.exemplo.com/bar " });
  assert.ok("dados" in r);
  assert.equal(r.dados.link_cardapio, "https://cardapio.exemplo.com/bar");
  assert.ok("erro" in lerAjustes({ ...base, link_cardapio: "javascript:alert(1)" }));
  assert.ok("erro" in lerAjustes({ ...base, link_cardapio: "http://cardapio.exemplo.com" }));
});

test("link que não é https, preço ruim e cardápio quebrado são recusados", () => {
  assert.ok("erro" in lerAjustes({ ...base, link_avaliacao: "javascript:alert(1)" }));
  assert.ok("erro" in lerAjustes({ ...base, cardapio: '[{"cat":"x","itens":[["a","","abc"]]}]' }));
  assert.ok("erro" in lerAjustes({ ...base, cardapio: "[null]" }));
});
