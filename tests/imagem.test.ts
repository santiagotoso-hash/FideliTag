import { test } from "node:test";
import assert from "node:assert/strict";
import { formatoDaImagem } from "../src/lib/imagem.ts";

const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));

test("formato vem do conteúdo", () => {
  assert.equal(formatoDaImagem(bytes("\x89PNG\r\n")), "png");
  assert.equal(formatoDaImagem(bytes("\xff\xd8\xff\xe0")), "jpeg");
  assert.equal(formatoDaImagem(bytes("RIFF0000WEBPVP8 ")), "webp");
  assert.equal(formatoDaImagem(bytes('<svg onload="x()">')), null);
  assert.equal(formatoDaImagem(bytes("RIFF0000WAVE")), null);
});
