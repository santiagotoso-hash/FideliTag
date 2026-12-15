import { test } from "node:test";
import assert from "node:assert/strict";
import { linkDaPromocao } from "../src/lib/promo.ts";

test("mensagem leva primeiro nome, link e como sair", () => {
  const url = new URL(linkDaPromocao("5511999999999", "Ana Souza", "Chope em dobro & petisco!", "https://x.test/p/1"));
  assert.equal(url.pathname, "/5511999999999");
  assert.equal(url.searchParams.get("text"), "Olá, Ana! Chope em dobro & petisco!\nhttps://x.test/p/1\n\nPara não receber mais, responda SAIR.");
});
