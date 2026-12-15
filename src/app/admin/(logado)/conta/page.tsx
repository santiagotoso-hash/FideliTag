import Formulario, { CamposDeSenhaNova } from "@/components/painel/Formulario";
import { exigirSuperadmin } from "@/lib/admin";
import { trocarSenhaAdmin } from "../../actions";

export default async function Conta() {
  const { email } = await exigirSuperadmin();
  return (
    <Formulario acao={trocarSenhaAdmin} titulo="Minha senha" botao="Trocar senha" className="caixa secao">
      <p className="suave">Login: {email}</p>
      <label>
        Senha atual
        <input name="atual" type="password" autoComplete="current-password" required />
      </label>
      <CamposDeSenhaNova />
    </Formulario>
  );
}
