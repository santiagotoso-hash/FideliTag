import { test } from "node:test";
import assert from "node:assert/strict";
import { resumirCarimbos, type PedidoDoRelatorio } from "../src/lib/relatorio.ts";

const agora = new Date("2026-12-16T20:00:00-03:00");
const pedido = (i: number, decidido_por: string): PedidoDoRelatorio => ({
  status: "aprovado",
  criado_em: "2026-12-16T18:00:00-03:00",
  expira_em: "2026-12-16T18:05:00-03:00",
  decidido_por,
  cliente_id: `c${i}`,
  tags_tentadas: ["t1"],
  clientes: { nome: `Cliente ${i}` },
});
const nomes = new Map([["dono", "Dono"], ["automatico", "Automático"], ["g1", "Gil"], ["g2", "Ana"]]);

test("carimbos automáticos aparecem como 'Automático' e não geram alerta de garçom", () => {
  const pedidos = [...Array.from({ length: 30 }, (_, i) => pedido(i, "automatico")), pedido(99, "g1")];
  const r = resumirCarimbos(pedidos, nomes, agora);
  assert.deepEqual(r.porGarcom[0], ["Automático", 30]);
  assert.deepEqual(r.alertas, []);
});

test("garçom que aprova mais que o dobro da média ainda gera alerta", () => {
  const pedidos = [...Array.from({ length: 12 }, (_, i) => pedido(i, "g1")), pedido(50, "g2"), pedido(51, "g2")];
  const r = resumirCarimbos(pedidos, nomes, agora);
  assert.ok(r.alertas.some((a) => a.startsWith("Gil aprovou 12")));
});
