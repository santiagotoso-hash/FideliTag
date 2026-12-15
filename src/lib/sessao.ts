import "server-only";
import { createHash, randomBytes } from "node:crypto";

// Um cookie por estabelecimento: o cadastro de um bar não vale em outro.
export const cookieCliente = (slug: string) => `nfc_cliente_${slug}`;
export const cookieToque = (slug: string) => `nfc_toque_${slug}`;

export const novoToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const opcoesCookie = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});
