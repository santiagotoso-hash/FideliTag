// Sugestão de cadastros duplicados: mesmo primeiro nome e mesmo aniversário, com WhatsApp diferente.
import { primeiroNome } from "./cadastro.ts";

export type Candidato = {
  id: string;
  nome: string;
  whatsapp: string;
  aniversario_dia: number | null;
  aniversario_mes: number | null;
  visitas: number;
  carimbos_total: number;
  criado_em: string;
};

/** Grupos com 2 ou mais cadastros. Dentro do grupo, o primeiro é o sugerido para ficar (mais carimbos, depois visitas, depois o mais antigo). */
export function gruposDuplicados<T extends Candidato>(clientes: T[]): T[][] {
  const grupos = new Map<string, T[]>();
  for (const c of clientes) {
    const primeiro = primeiroNome(c.nome);
    if (!c.aniversario_dia || !c.aniversario_mes || primeiro.length < 2) continue;
    const chave = `${c.aniversario_mes}-${c.aniversario_dia}-${primeiro}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), c]);
  }
  return [...grupos.values()]
    .filter((g) => g.length >= 2)
    .map((g) =>
      [...g].sort(
        (a, b) => b.carimbos_total - a.carimbos_total || b.visitas - a.visitas || a.criado_em.localeCompare(b.criado_em),
      ),
    )
    .sort((a, b) => b.length - a.length || a[0].nome.localeCompare(b[0].nome, "pt-BR"));
}
