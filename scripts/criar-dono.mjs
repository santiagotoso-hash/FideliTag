// Cria o login do dono de um bar. Uso (pela LitoCode):
//   npm run criar-dono -- email@do.dono slug-do-bar
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, slug] = process.argv.slice(2);
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!email || !slug) sair("Uso: npm run criar-dono -- email slug");
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) sair("Defina SUPABASE_URL e SUPABASE_SECRET_KEY no .env.local.");

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

const banco = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const bar = await banco.from("estabelecimentos").select("id, nome").eq("slug", slug).maybeSingle();
if (bar.error) sair(bar.error.message);
if (!bar.data) sair(`Não existe estabelecimento "${slug}".`);

const senha = randomBytes(12).toString("base64url");
const usuario = await banco.auth.admin.createUser({ email, password: senha, email_confirm: true });
if (usuario.error) sair(usuario.error.message);

const vinculo = await banco.from("donos").insert({ user_id: usuario.data.user.id, estabelecimento_id: bar.data.id });
if (vinculo.error) {
  await banco.auth.admin.deleteUser(usuario.data.user.id);
  sair(vinculo.error.message);
}

console.log(`Login criado para ${bar.data.nome}\n  e-mail: ${email}\n  senha:  ${senha}\nA senha não será mostrada de novo.`);
