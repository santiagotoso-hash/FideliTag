import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const pinValido = (pin: string) => /^\d{4,6}$/.test(pin);

export function hashPin(pin: string, sal = randomBytes(16).toString("hex")): string {
  return `${sal}:${scryptSync(pin, sal, 32).toString("hex")}`;
}

export function confereP(pin: string, guardado: string): boolean {
  const [sal, hash] = guardado.split(":");
  return timingSafeEqual(scryptSync(pin, sal, 32), Buffer.from(hash, "hex"));
}
