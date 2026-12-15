// Cria (ou redefine a senha de) um superadmin da LitoCode. Uso:
//   npm run criar-admin -- email@litocode.com
// O primeiro admin só pode nascer por aqui; os outros se criam em /admin/administradores.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email] = process.argv.slice(2);
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!email) sair("Uso: npm run criar-admin -- email");
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) sair("Defina SUPABASE_URL e SUPABASE_SECRET_KEY no .env.local.");

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

const banco = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const senha = randomBytes(12).toString("base64url");

const criado = await banco.auth.admin.createUser({ email, password: senha, email_confirm: true });
let userId = criado.data.user?.id;
let acao = "criado";

if (criado.error) {
  if (criado.error.code !== "email_exists") sair(criado.error.message);
  // Já tem login: só vale se já for superadmin (não toma conta do login de um dono de bar).
  const { data: lista, error } = await banco.auth.admin.listUsers({ perPage: 1000 });
  if (error) sair(error.message);
  userId = lista.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  const existente = await banco.from("superadmins").select("user_id").eq("user_id", userId).maybeSingle();
  if (!existente.data) sair("Esse e-mail já é login de outra pessoa (não é admin). Use outro e-mail.");
  const troca = await banco.auth.admin.updateUserById(userId, { password: senha });
  if (troca.error) sair(troca.error.message);
  acao = "senha redefinida";
} else {
  const vinculo = await banco.from("superadmins").insert({ user_id: userId });
  if (vinculo.error) {
    await banco.auth.admin.deleteUser(userId);
    sair(vinculo.error.message);
  }
}

console.log(`Admin ${acao}\n  e-mail: ${email}\n  senha:  ${senha}\nA senha não será mostrada de novo. Entre em /admin.`);
