import { test } from "node:test";
import assert from "node:assert/strict";
import { emailValido, gerarSenha, gerarSlug, lerNovoRestaurante, lerUid, linkParaGravar, slugValido } from "../src/lib/admin-regras.ts";

test("slug tira acento, símbolo e hífen sobrando", () => {
  assert.equal(gerarSlug("Boteco do Zé & Cia"), "boteco-do-ze-cia");
  assert.equal(gerarSlug("  --Açaí  da Praça!! "), "acai-da-praca");
  assert.equal(gerarSlug("!!!"), "");
});

test("slug longo é cortado sem terminar em hífen", () => {
  const slug = gerarSlug("a".repeat(49) + " b");
  assert.ok(slug.length <= 50 && !slug.endsWith("-"));
  assert.ok(slugValido(slug));
});

test("slug e e-mail inválidos", () => {
  assert.equal(slugValido("Boteco"), false);
  assert.equal(slugValido("a--b"), false);
  assert.equal(slugValido("x"), false);
  assert.equal(emailValido("dono@bar.com"), true);
  assert.equal(emailValido("dono@bar"), false);
  assert.equal(emailValido("do no@bar.com"), false);
});

test("senha provisória tem 16 caracteres e muda a cada vez", () => {
  const a = gerarSenha();
  assert.match(a, /^[A-Za-z0-9_-]{16}$/);
  assert.notEqual(a, gerarSenha());
});

test("UID aceita ':' e minúsculas; rejeita o resto", () => {
  assert.equal(lerUid("04:a1:b2:c3:d4:e5:f7"), "04A1B2C3D4E5F7");
  assert.equal(lerUid("  "), null);
  assert.equal(lerUid("04A1B2"), undefined);
  assert.equal(lerUid("ZZA1B2C3D4E5F7"), undefined);
});

test("link da tag usa o espelhamento da NTAG213", () => {
  assert.equal(linkParaGravar("https://x.app", "ab12cd34"), "https://x.app/t/ab12cd34?m=00000000000000x000000");
});

test("novo restaurante: slug sai do nome, e-mail em minúsculas", () => {
  const r = lerNovoRestaurante({ nome: "Bar do Zé", slug: "", email: " DONO@Bar.com ", mesas: "12", balcao: "on" });
  assert.deepEqual(r, { dados: { nome: "Bar do Zé", slug: "bar-do-ze", email: "dono@bar.com", mesas: 12, balcao: true } });
});

test("novo restaurante recusa dados ruins", () => {
  const base = { nome: "Bar", slug: "", email: "a@b.co", mesas: "" };
  assert.ok("erro" in lerNovoRestaurante({ ...base, nome: "A" }));
  assert.ok("erro" in lerNovoRestaurante({ ...base, slug: "Slug Ruim" }));
  assert.ok("erro" in lerNovoRestaurante({ ...base, email: "x" }));
  assert.ok("erro" in lerNovoRestaurante({ ...base, mesas: "201" }));
  assert.ok("erro" in lerNovoRestaurante({ ...base, mesas: "2.5" }));
  assert.ok("dados" in lerNovoRestaurante(base));
});

import { itensDeQr, nomeDeArquivo } from "../src/lib/qr.ts";

test("QR: página primeiro, depois balcão e mesas em ordem numérica", () => {
  const tags = [
    { tipo: "mesa", mesa_numero: 10, codigo_curto: "aaaa1010" },
    { tipo: "mesa", mesa_numero: 2, codigo_curto: "bbbb0002" },
    { tipo: "balcao", mesa_numero: null, codigo_curto: "cccc0000" },
  ];
  const r = itensDeQr("https://x.app", "bar-do-ze", "Bar do Zé", tags);
  assert.deepEqual(r.map((i) => i.titulo), ["Página do restaurante", "Balcão", "Mesa 2", "Mesa 10"]);
  assert.equal(r[0].link, "https://x.app/e/bar-do-ze");
  assert.equal(r[0].legenda, "Bar do Zé");
  assert.equal(r[3].link, "https://x.app/t/aaaa1010");
});

test("QR: nunca inclui chaveiro nem UID", () => {
  const r = itensDeQr("https://x.app", "s", "S", [{ tipo: "carimbo", mesa_numero: null, codigo_curto: "zzzzzzzz" }]);
  assert.deepEqual(r.map((i) => i.titulo), ["Página do restaurante"]);
});

test("QR: nome de arquivo seguro", () => {
  assert.equal(nomeDeArquivo("Mesa 7"), "mesa-7");
  assert.equal(nomeDeArquivo("Página do restaurante"), "pagina-do-restaurante");
  assert.equal(nomeDeArquivo("!!!"), "qr");
});
