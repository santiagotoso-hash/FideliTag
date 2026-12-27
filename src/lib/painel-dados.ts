import "server-only";

export type LinhaCliente = {
  id: string;
  nome: string;
  whatsapp: string;
  aniversario_dia: number | null;
  aniversario_mes: number | null;
  aceita_promocoes: boolean;
  consentimento_em: string | null;
  criado_em: string;
  visitas: number;
  ultima_visita: string | null;
  carimbos_total: number;
  datas_visitas: string[]; // "AAAA-MM-DD", da mais recente para a mais antiga
};

/** A API devolve no máximo 1000 linhas por vez; junta todas as páginas. */
export async function todas<T>(pagina: (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const linhas: T[] = [];
  for (;;) {
    const { data, error } = await pagina(linhas.length, linhas.length + 999);
    if (error) throw error;
    const lote = data as T[];
    linhas.push(...lote);
    if (lote.length < 1000) return linhas;
  }
}

export const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "";

export const data = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";

export const aniversario = (c: { aniversario_dia: number | null; aniversario_mes: number | null }) =>
  c.aniversario_dia ? `${String(c.aniversario_dia).padStart(2, "0")}/${String(c.aniversario_mes).padStart(2, "0")}` : "";

export const telefone = (w: string) => `(${w.slice(2, 4)}) ${w.slice(4, -4)}-${w.slice(-4)}`;

/** Dia sem hora ("AAAA-MM-DD") para dd/mm/aaaa. Não passa por Date, que voltaria um dia no fuso de Brasília. */
export const diaBR = (d: string) => d.split("-").reverse().join("/");
