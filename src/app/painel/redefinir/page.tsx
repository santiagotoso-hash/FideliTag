import Link from "next/link";
import Formulario, { CamposDeSenhaNova } from "@/components/painel/Formulario";
import { redefinirSenha } from "../senha-actions";

// O endereço leva o token: não repassar como referência a outros sites.
export const metadata = { title: "Nova senha", referrer: "no-referrer" };

export default async function Redefinir({ searchParams }: { searchParams: Promise<{ token_hash?: string }> }) {
  const token = (await searchParams).token_hash;
  const novoPedido = (
    <Link className="suave" href="/painel/esqueci">
      Pedir um novo link
    </Link>
  );

  if (!token) {
    return (
      <div className="entrada caixa">
        <h1>Link incompleto</h1>
        <p>Abra o link que chegou no seu e-mail ou peça outro.</p>
        {novoPedido}
      </div>
    );
  }
  return (
    <Formulario acao={redefinirSenha} titulo="Nova senha" botao="Salvar e entrar" rodape={novoPedido}>
      <input type="hidden" name="token_hash" value={token} />
      <CamposDeSenhaNova />
    </Formulario>
  );
}
