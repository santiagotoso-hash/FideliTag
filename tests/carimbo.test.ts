import { test } from "node:test";
import assert from "node:assert/strict";
import { abertoAgora, lerHorarios, type Horarios } from "../src/lib/horario.ts";
import { confereP, hashPin, pinValido } from "../src/lib/pin.ts";

const SP = "America/Sao_Paulo";
const em = (iso: string) => new Date(iso + "-03:00");
// Sexta das 18h às 02h. 2026-12-11 é sexta.
const sexta: Horarios = { "5": ["18:00", "02:00"] };

test("horário com virada da meia-noite e 1 h de tolerância", () => {
  assert.equal(abertoAgora(sexta, SP, em("2026-12-11T17:59")), false);
  assert.equal(abertoAgora(sexta, SP, em("2026-12-11T18:00")), true);
  assert.equal(abertoAgora(sexta, SP, em("2026-12-12T01:30")), true);
  assert.equal(abertoAgora(sexta, SP, em("2026-12-12T03:00")), true);
  assert.equal(abertoAgora(sexta, SP, em("2026-12-12T03:01")), false);
  assert.equal(abertoAgora(sexta, SP, em("2026-12-12T18:00")), false);
});

test("sem horário preenchido não bloqueia", () => {
  assert.equal(abertoAgora({}, SP, em("2026-12-11T04:00")), true);
});

test("formulário de horários", () => {
  assert.deepEqual(lerHorarios({ abre5: "18:00", fecha5: "02:00" }), { dados: sexta });
  assert.ok("erro" in lerHorarios({ abre1: "18:00" }));
  assert.ok("erro" in lerHorarios({ abre1: "25:00", fecha1: "02:00" }));
});

test("PIN", () => {
  const h = hashPin("4821");
  assert.equal(confereP("4821", h), true);
  assert.equal(confereP("4822", h), false);
  assert.ok(pinValido("123456") && !pinValido("123") && !pinValido("12a4"));
});
