import Link from "next/link";
import Formulario from "@/components/painel/Formulario";
import { pedirRecuperacao } from "../senha-actions";

export default function EsqueciSenha() {
  return (
    <Formulario
      acao={pedirRecuperacao}
      titulo="Esqueci minha senha"
      botao="Enviar link"
      rodape={
        <Link className="suave" href="/painel/entrar">
          Voltar para o login
        </Link>
      }
    >
      <label>
        E-mail
        <input name="email" type="email" autoComplete="username" required />
      </label>
    </Formulario>
  );
}
