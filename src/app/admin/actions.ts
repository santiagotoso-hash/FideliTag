"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirSuperadmin } from "@/lib/admin";
import { emailValido, gerarSenha, lerNovoRestaurante, lerUid } from "@/lib/admin-regras";
import { sessaoDoDono } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { enviarTeste, gravarConfig } from "@/lib/whatsapp-envios";
import type { Retorno } from "../painel/actions";
import { trocarSenha } from "../painel/senha-actions";

/** `senha` só existe na resposta que a cria: ela não fica guardada em lugar nenhum. */
export type Credencial = { erro?: string; ok?: string; email?: string; senha?: string; slug?: string } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (form: FormData, nome: string) => String(form.get(nome) ?? "").trim();
const falhou = { erro: "Não deu para salvar agora. Tente de novo." };
const atualizarTela = () => revalidatePath("/admin", "layout");

export async function entrarAdmin(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const banco = await sessaoDoDono();
  const { data, error } = await banco.auth.signInWithPassword({
    email: texto(form, "email"),
    password: String(form.get("senha") ?? ""),
  });
  if (error) {
    if (error.status === 429) return { erro: "Muitas tentativas. Espere um pouco." };
    if (error.code !== "invalid_credentials") console.error("entrarAdmin:", error.code, error.message);
    return { erro: "E-mail ou senha incorretos." };
  }
  const { data: linha } = await db().from("superadmins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!linha) {
    // Login válido, mas de dono de bar: não entra e não sobra sessão aberta. Mesma mensagem, para não revelar nada.
    await banco.auth.signOut();
    return { erro: "E-mail ou senha incorretos." };
  }
  redirect("/admin");
}

/** Troca a senha de quem está logado. Pede a senha atual e derruba as outras sessões (ver trocarSenha). */
export async function trocarSenhaAdmin(anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  return trocarSenha(anterior, form);
}

export async function sairDoAdmin() {
  const banco = await sessaoDoDono();
  const { data } = await banco.auth.getUser();
  if (data.user) await db().from("admin_visitas").delete().eq("user_id", data.user.id);
  await banco.auth.signOut();
  redirect("/admin/entrar");
}

/** Cria o login com senha provisória. O vínculo (dono ou superadmin) é gravado por quem chamou. */
async function criarLogin(email: string): Promise<{ id: string; senha: string } | { erro: string }> {
  const senha = gerarSenha();
  const { data, error } = await db().auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) {
    if (error.code === "email_exists") return { erro: "Esse e-mail já tem login." };
    console.error("criarLogin:", error.code, error.message);
    return falhou;
  }
  return { id: data.user.id, senha };
}

export async function criarRestaurante(_anterior: Credencial, form: FormData): Promise<Credencial> {
  await exigirSuperadmin();
  const lido = lerNovoRestaurante(Object.fromEntries([...form].map(([k, v]) => [k, String(v)])));
  if ("erro" in lido) return { erro: lido.erro };
  const { nome, slug, email, mesas } = lido.dados;
  const banco = db();

  const novo = await banco.from("estabelecimentos").insert({ nome, slug }).select("id").single();
  if (novo.error) return novo.error.code === "23505" ? { erro: "Já existe um restaurante com esse endereço." } : falhou;
  const id = novo.data.id;
  // Qualquer falha daqui para frente desfaz o que já foi criado.
  const desfazer = async (usuario?: string) => {
    if (usuario) await banco.auth.admin.deleteUser(usuario);
    await banco.from("estabelecimentos").delete().eq("id", id);
  };

  const login = await criarLogin(email);
  if ("erro" in login) {
    await desfazer();
    return { erro: login.erro };
  }
  const vinculo = await banco.from("donos").insert({ user_id: login.id, estabelecimento_id: id });
  if (vinculo.error) {
    await desfazer(login.id);
    return falhou;
  }

  const tags = [
    ...Array.from({ length: mesas }, (_, i) => ({ estabelecimento_id: id, tipo: "mesa", mesa_numero: i + 1 })),
  ];
  if (tags.length) {
    const { error } = await banco.from("tags").insert(tags);
    if (error) {
      await desfazer(login.id);
      return falhou;
    }
  }
  atualizarTela();
  return { ok: `${nome} criado.`, email, senha: login.senha, slug };
}

const restauranteExiste = async (id: string) =>
  UUID.test(id) && !!(await db().from("estabelecimentos").select("id").eq("id", id).maybeSingle()).data;

export async function renomearRestaurante(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  const nome = texto(form, "nome");
  if (nome.length < 2 || nome.length > 80) return { erro: "O nome precisa ter de 2 a 80 letras." };
  if (!UUID.test(id)) return falhou;
  const { error } = await db().from("estabelecimentos").update({ nome }).eq("id", id);
  if (error) return falhou;
  atualizarTela();
  return { ok: "Nome salvo." };
}

/** Mesma escolha do painel do dono, feita pela LitoCode. */
export async function definirModoCarimboAdmin(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  if (!UUID.test(id)) return falhou;
  const automatico = form.get("modo") === "automatico";
  const { error } = await db().from("estabelecimentos").update({ carimbo_automatico: automatico }).eq("id", id);
  if (error) return falhou;
  atualizarTela();
  return { ok: automatico ? "Carimbo automático ligado." : "Agora o garçom aprova cada carimbo." };
}

/** Desativar tira a página e os toques do ar sem apagar nada; dá para reativar. */
export async function ativarRestaurante(id: string, ativo: boolean): Promise<void> {
  await exigirSuperadmin();
  if (!UUID.test(id)) return;
  const { error } = await db().from("estabelecimentos").update({ ativo }).eq("id", id);
  if (error) throw error;
  atualizarTela();
}

/** Só mexe em logins que pertencem mesmo àquele restaurante. */
async function loginDoRestaurante(userId: string, estabelecimentoId: string): Promise<boolean> {
  if (!UUID.test(userId) || !UUID.test(estabelecimentoId)) return false;
  const { data } = await db().from("donos").select("user_id").eq("user_id", userId).eq("estabelecimento_id", estabelecimentoId).maybeSingle();
  return !!data;
}

export async function criarAcesso(_anterior: Credencial, form: FormData): Promise<Credencial> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  const email = texto(form, "email").toLowerCase();
  if (!emailValido(email)) return { erro: "Confira o e-mail." };
  if (!(await restauranteExiste(id))) return falhou;
  const login = await criarLogin(email);
  if ("erro" in login) return { erro: login.erro };
  const { error } = await db().from("donos").insert({ user_id: login.id, estabelecimento_id: id });
  if (error) {
    await db().auth.admin.deleteUser(login.id);
    return falhou;
  }
  atualizarTela();
  return { ok: "Acesso criado.", email, senha: login.senha };
}

export async function redefinirAcesso(userId: string, estabelecimentoId: string): Promise<Credencial> {
  await exigirSuperadmin();
  if (!(await loginDoRestaurante(userId, estabelecimentoId))) return falhou;
  const senha = gerarSenha();
  const { data, error } = await db().auth.admin.updateUserById(userId, { password: senha });
  if (error) {
    console.error("redefinirAcesso:", error.code, error.message);
    return falhou;
  }
  return { ok: "Senha nova criada.", email: data.user.email ?? "", senha };
}

export async function removerAcesso(userId: string, estabelecimentoId: string): Promise<Retorno> {
  await exigirSuperadmin();
  if (!(await loginDoRestaurante(userId, estabelecimentoId))) return falhou;
  // Apagar o usuário leva o vínculo junto (on delete cascade) e derruba o login.
  const { error } = await db().auth.admin.deleteUser(userId);
  if (error) return falhou;
  atualizarTela();
  return { ok: "Acesso removido." };
}

/** Cria as mesas que faltam até o número pedido (nunca apaga). */
export async function criarMesas(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  const total = Number(texto(form, "mesas") || 0);
  if (!Number.isInteger(total) || total < 0 || total > 200) return { erro: "O número de mesas vai de 0 a 200." };
  if (!(await restauranteExiste(id))) return falhou;

  const atuais = await db().from("tags").select("tipo, mesa_numero").eq("estabelecimento_id", id).eq("tipo", "mesa");
  if (atuais.error) return falhou;
  const temMesa = new Set(atuais.data.filter((t) => t.tipo === "mesa").map((t) => t.mesa_numero));
  const novas = [
    ...Array.from({ length: total }, (_, i) => i + 1)
      .filter((n) => !temMesa.has(n))
      .map((n) => ({ estabelecimento_id: id, tipo: "mesa", mesa_numero: n })),
  ];
  if (!novas.length) return { ok: "Nada a criar: já existe tudo isso." };
  const { error } = await db().from("tags").insert(novas);
  if (error) return falhou;
  atualizarTela();
  return { ok: `${novas.length} ${novas.length === 1 ? "tag criada" : "tags criadas"}.` };
}

export async function salvarUid(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  const uid = lerUid(texto(form, "uid"));
  if (uid === undefined) return { erro: "O UID tem 14 caracteres (0-9 e A-F), ex.: 04A1B2C3D4E5F7." };
  if (!UUID.test(id)) return falhou;
  // Trocar o chip zera o contador: ele pertencia ao chip anterior.
  const { data, error } = await db().from("tags").update({ uid, ultimo_contador: null }).eq("id", id).eq("tipo", "mesa").select("id");
  if (error) return error.code === "23505" ? { erro: "Esse UID já está em outra tag." } : falhou;
  if (!data.length) return falhou;
  atualizarTela();
  return { ok: uid ? "UID salvo." : "UID removido." };
}

export async function criarAdmin(_anterior: Credencial, form: FormData): Promise<Credencial> {
  await exigirSuperadmin();
  const email = texto(form, "email").toLowerCase();
  if (!emailValido(email)) return { erro: "Confira o e-mail." };
  const login = await criarLogin(email);
  if ("erro" in login) return { erro: login.erro };
  const { error } = await db().from("superadmins").insert({ user_id: login.id });
  if (error) {
    await db().auth.admin.deleteUser(login.id);
    return falhou;
  }
  atualizarTela();
  return { ok: "Administrador criado.", email, senha: login.senha };
}

/** Senha nova para OUTRO administrador (a própria se troca em /admin/conta, com a senha atual). */
export async function redefinirAdmin(userId: string): Promise<Credencial> {
  const { userId: euMesmo } = await exigirSuperadmin();
  if (!UUID.test(userId) || userId === euMesmo) return falhou;
  const { data: linha } = await db().from("superadmins").select("user_id").eq("user_id", userId).maybeSingle();
  if (!linha) return falhou;
  const senha = gerarSenha();
  const { data, error } = await db().auth.admin.updateUserById(userId, { password: senha });
  if (error) {
    console.error("redefinirAdmin:", error.code, error.message);
    return falhou;
  }
  return { ok: "Senha nova criada.", email: data.user.email ?? "", senha };
}

export async function removerAdmin(userId: string): Promise<Retorno> {
  const { userId: euMesmo } = await exigirSuperadmin();
  if (!UUID.test(userId)) return falhou;
  if (userId === euMesmo) return { erro: "Você não pode remover o seu próprio acesso." };
  const { data } = await db().from("superadmins").select("user_id").eq("user_id", userId).maybeSingle();
  if (!data) return falhou;
  const { error } = await db().auth.admin.deleteUser(userId);
  if (error) return falhou;
  atualizarTela();
  return { ok: "Administrador removido." };
}

/** Módulo de fila de espera: só o admin da plataforma liga ou desliga. */
export async function definirModuloFila(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  if (!UUID.test(id)) return falhou;
  const ativo = form.get("ativo") === "sim";
  const { error } = await db().from("fila_config").upsert({ estabelecimento_id: id, modulo_ativo: ativo });
  if (error) {
    console.error("definirModuloFila:", error.code, error.message);
    return falhou;
  }
  atualizarTela();
  return { ok: ativo ? "Fila ligada." : "Fila desligada." };
}

/** WhatsApp (API) de um restaurante, configurado pelo superadmin. */
export async function salvarWhatsappAdmin(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  if (!UUID.test(id)) return falhou;
  const r = await gravarConfig(id, form);
  atualizarTela();
  return r;
}

export async function testarWhatsappAdmin(_anterior: Retorno, form: FormData): Promise<Retorno> {
  await exigirSuperadmin();
  const id = texto(form, "id");
  if (!UUID.test(id)) return falhou;
  return enviarTeste(id, String(form.get("telefone") ?? ""));
}

/** Entra no painel do restaurante com as mesmas permissões do dono (para ajudar na configuração). */
export async function entrarNoPainel(estabelecimentoId: string): Promise<void> {
  const { userId } = await exigirSuperadmin();
  if (!UUID.test(estabelecimentoId)) return;
  const { error } = await db().from("admin_visitas").upsert({ user_id: userId, estabelecimento_id: estabelecimentoId, criado_em: new Date().toISOString() });
  if (error) throw error;
  redirect("/painel");
}

/** Sai do painel do restaurante e volta para a página dele no admin. */
export async function voltarAoAdmin(): Promise<void> {
  const { userId } = await exigirSuperadmin();
  const { data: visita } = await db().from("admin_visitas").select("estabelecimento_id, estabelecimentos(slug)").eq("user_id", userId).maybeSingle();
  await db().from("admin_visitas").delete().eq("user_id", userId);
  const slug = (visita?.estabelecimentos as unknown as { slug: string } | null)?.slug;
  redirect(slug ? `/admin/r/${slug}` : "/admin");
}
