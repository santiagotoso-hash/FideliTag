// Horário de funcionamento. Chaves "0" (domingo) a "6"; dia ausente = fechado.
// Objeto vazio = o dono ainda não preencheu: aceita pedidos a qualquer hora.
export type Horarios = Record<string, [abre: string, fecha: string]>;

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const TOLERANCIA = 60;

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export function abertoAgora(horarios: Horarios, fuso: string, agora = new Date()): boolean {
  if (Object.keys(horarios).length === 0) return true;
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: fuso, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(agora)
      .map((p) => [p.type, p.value]),
  );
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(partes.weekday);
  const hora = Number(partes.hour) * 60 + Number(partes.minute);

  // O turno de ontem pode passar da meia-noite.
  return [0, 1].some((atras) => {
    const turno = horarios[String((dia - atras + 7) % 7)];
    if (!turno) return false;
    const abre = minutos(turno[0]);
    let fecha = minutos(turno[1]);
    if (fecha <= abre) fecha += 1440;
    const instante = hora + atras * 1440;
    return instante >= abre && instante <= fecha + TOLERANCIA;
  });
}

/** Lê os campos abre0/fecha0 … abre6/fecha6 do formulário. */
export function lerHorarios(campos: Record<string, string>): { dados: Horarios } | { erro: string } {
  const dados: Horarios = {};
  for (let d = 0; d < 7; d++) {
    const abre = campos[`abre${d}`] ?? "";
    const fecha = campos[`fecha${d}`] ?? "";
    if (!abre && !fecha) continue;
    if (![abre, fecha].every((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h))) return { erro: `Preencha abertura e fechamento de ${DIAS[d]}.` };
    dados[String(d)] = [abre, fecha];
  }
  return { dados };
}
