import "server-only";
import { createClient } from "@supabase/supabase-js";

export function db() {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !chave) throw new Error("Defina SUPABASE_URL e SUPABASE_SECRET_KEY (veja .env.example).");
  return createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}
