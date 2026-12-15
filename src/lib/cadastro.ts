// Validação do cadastro. Usada no servidor; a máscara também roda no navegador.

const DDDS = new Set(
  ("11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 " +
    "51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 " +
    "91 92 93 94 95 96 97 98 99").split(" "),
);

/** Recebe "(11) 99999-9999" (ou com 55 na frente) e devolve "5511999999999". */
export function normalizarWhatsApp(entrada: string): string | null {
  let d = entrada.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (!DDDS.has(d.slice(0, 2))) return null;
  const celular = d.length === 11 && d[2] === "9";
  const fixo = d.length === 10 && /[2-5]/.test(d[2]); // WhatsApp Business aceita fixo
  return celular || fixo ? "55" + d : null;
}

export function mascararWhatsApp(entrada: string): string {
  let d = entrada.replace(/\D/g, "");
  // Preenchimento automático costuma trazer o +55.
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length > 6) return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
  if (d.length > 2) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return d;
}

/** "Ângela  Lima" -> "angela lima": para comparar nomes sem acento, maiúscula ou espaço sobrando. */
const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();

/** Primeiro nome sem acento nem maiúscula ("Ângela Lima" -> "angela"). */
export const primeiroNome = (nome: string): string => semAcento(nome).split(" ")[0] ?? "";

/** Mesmo primeiro nome? Com o mesmo aniversário, indica que pode ser a mesma pessoa com outro número. */
export function mesmoPrimeiroNome(a: string, b: string): boolean {
  return primeiroNome(a).length >= 2 && primeiroNome(a) === primeiroNome(b);
}

/** Aniversário é opcional, mas dia e mês vêm juntos e precisam existir. */
export function lerAniversario(dia: string, mes: string): { dia: number; mes: number } | null | "invalido" {
  if (!dia && !mes) return null;
  const d = Number(dia);
  const m = Number(mes);
  if (!Number.isInteger(d) || !Number.isInteger(m) || m < 1 || m > 12) return "invalido";
  const diasNoMes = new Date(2024, m, 0).getDate(); // 2024 é bissexto: 29/02 vale
  return d >= 1 && d <= diasNoMes ? { dia: d, mes: m } : "invalido";
}
