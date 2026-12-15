"use server";

import { redirect } from "next/navigation";
import { exigirDono, sessaoDoDono } from "@/lib/auth";
import { problemaNaSenha } from "@/lib/senha";
import type { Retorno } from "./actions";

const campo = (form: FormData, nome: string) => String(form.get(nome) ?? "");

export async function trocarSenha(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const { banco } = await exigirDono();
  const atual = campo(form, "atual");
  const nova = campo(form, "nova");
  const problema = problemaNaSenha(nova, campo(form, "repetida"));
  if (problema) return { erro: problema };

  // Pede a senha atual: um celular esquecido logado não basta para trocá-la.
  const { data } = await banco.auth.getUser();
  const conferencia = await banco.auth.signInWithPassword({ email: data.user?.email ?? "", password: atual });
  if (conferencia.error) {
    return { erro: conferencia.error.status === 429 ? "Muitas tentativas. Espere um pouco." : "A senha atual não confere." };
  }

  const { error } = await banco.auth.updateUser({ password: nova });
  if (error) {
    if (error.code === "same_password") return { erro: "A nova senha é igual à atual." };
    console.error("trocarSenha:", error.code, error.message);
    return { erro: "Não deu para trocar agora. Tente de novo." };
  }
  await banco.auth.signOut({ scope: "others" });
  return { ok: "Senha trocada. Outros aparelhos precisam entrar de novo." };
}

export async function pedirRecuperacao(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const email = campo(form, "email").trim();
  if (!email) return { erro: "Digite o seu e-mail." };
  const banco = await sessaoDoDono();
  const { error } = await banco.auth.resetPasswordForEmail(email);
  if (error) {
    console.error("pedirRecuperacao:", error.code, error.message);
    if (error.status === 429) return { erro: "Muitos pedidos. Espere alguns minutos." };
    return { erro: "Não deu para enviar agora. Fale com a LitoCode." };
  }
  // A resposta é a mesma exista ou não o e-mail.
  return { ok: "Se esse e-mail tiver acesso, o link chega em alguns minutos. Olhe também o spam." };
}

export async function redefinirSenha(_anterior: Retorno, form: FormData): Promise<Retorno> {
  const nova = campo(form, "nova");
  const problema = problemaNaSenha(nova, campo(form, "repetida"));
  if (problema) return { erro: problema };

  // O token só é gasto aqui, no envio: antivírus de e-mail que abre o link não o consome.
  const banco = await sessaoDoDono();
  const verificacao = await banco.auth.verifyOtp({ type: "recovery", token_hash: campo(form, "token_hash") });
  if (verificacao.error) return { erro: "Este link venceu ou já foi usado. Peça um novo." };

  const { error } = await banco.auth.updateUser({ password: nova });
  if (error && error.code !== "same_password") {
    console.error("redefinirSenha:", error.code, error.message);
    await banco.auth.signOut();
    return { erro: "Não deu para salvar a senha. Peça um novo link." };
  }
  await banco.auth.signOut({ scope: "others" });
  redirect("/painel");
}
