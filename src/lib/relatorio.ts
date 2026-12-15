// Resumo dos pedidos de carimbo para o dono. Sem dependências.
export type PedidoDoRelatorio = {
  status: "pendente" | "aprovado" | "recusado" | "expirado";
  criado_em: string;
  expira_em: string;
  decidido_por: string | null;
  cliente_id: string;
  tags_tentadas: string[];
  clientes: { nome: string } | null;
};

const MINIMO_PARA_ALERTA = 10;

export function resumirCarimbos(pedidos: PedidoDoRelatorio[], nomes: Map<string, string>, agora = new Date()) {
  const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const quem = (id: string | null) => (id ? (nomes.get(id) ?? "—") : "—");
  const dias = new Map<string, number>();
  const garcons = new Map<string, number>();
  const chaveirosPorClienteDia = new Map<string, { nome: string; dia: string; tags: Set<string> }>();
  const falhos: { criado_em: string; cliente: string; situacao: string; quem: string }[] = [];

  for (const p of pedidos) {
    const quando = dia(p.criado_em);
    const nome = p.clientes?.nome ?? "—";
    if (p.status === "aprovado") {
      dias.set(quando, (dias.get(quando) ?? 0) + 1);
      garcons.set(quem(p.decidido_por), (garcons.get(quem(p.decidido_por)) ?? 0) + 1);
    }
    const vencido = p.status === "pendente" && new Date(p.expira_em) <= agora;
    if (p.status === "recusado" || p.status === "expirado" || vencido) {
      falhos.push({ criado_em: p.criado_em, cliente: nome, situacao: p.status === "recusado" ? "Recusado" : "Expirado", quem: quem(p.decidido_por) });
    }
    const chave = `${p.cliente_id}|${quando}`;
    const registro = chaveirosPorClienteDia.get(chave) ?? { nome, dia: quando, tags: new Set<string>() };
    p.tags_tentadas.forEach((t) => registro.tags.add(t));
    chaveirosPorClienteDia.set(chave, registro);
  }

  const alertas: string[] = [];
  // "Muito acima": o dobro da média dos outros garçons.
  const deGarcons = [...garcons].filter(([n]) => n !== "Dono" && n !== "Automático");
  for (const [nome, total] of deGarcons) {
    const outros = deGarcons.filter(([n]) => n !== nome);
    if (!outros.length || total < MINIMO_PARA_ALERTA) continue;
    const media = outros.reduce((s, [, t]) => s + t, 0) / outros.length;
    if (total > 2 * media) alertas.push(`${nome} aprovou ${total} carimbos, mais que o dobro da média dos outros (${Math.round(media)}).`);
  }
  for (const r of chaveirosPorClienteDia.values()) {
    if (r.tags.size > 1) alertas.push(`${r.nome} usou ${r.tags.size} chaveiros diferentes em ${r.dia}.`);
  }

  return { porDia: [...dias], porGarcom: [...garcons].sort((a, b) => b[1] - a[1]), alertas, falhos };
}
