// Compartilhado entre o proxy.ts e o servidor.
export function configAuth() {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) throw new Error("Defina SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY (veja .env.example).");
  return {
    url,
    chave,
    // Não há cliente Supabase no navegador, então o cookie pode ser httpOnly.
    cookieOptions: { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" },
  };
}
