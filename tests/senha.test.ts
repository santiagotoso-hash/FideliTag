import { test } from "node:test";
import assert from "node:assert/strict";
import { problemaNaSenha } from "../src/lib/senha.ts";

test("regras da senha nova", () => {
  assert.ok(problemaNaSenha("curta", "curta"));
  assert.ok(problemaNaSenha("senha-boa-1", "senha-boa-2"));
  assert.ok(problemaNaSenha("á".repeat(40), "á".repeat(40)));
  assert.equal(problemaNaSenha("senha-boa-1", "senha-boa-1"), null);
});
