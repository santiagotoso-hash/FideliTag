import CampoSenha from "@/components/painel/CampoSenha";
import FormAjustes from "@/components/painel/FormAjustes";
import Formulario, { CamposDeSenhaNova } from "@/components/painel/Formulario";
import Horarios from "@/components/painel/Horarios";
import Imagens from "@/components/painel/Imagens";
import { exigirEstabelecimento } from "@/lib/auth";
import { urlImagem } from "@/lib/imagem";
import type { Estabelecimento } from "@/lib/tipos";
import { trocarSenha } from "../../senha-actions";

export default async function Ajustes() {
  const { banco } = await exigirEstabelecimento();
  const { data, error } = await banco
    .from("estabelecimentos")
    .select("nome, slogan, instagram, whatsapp, link_avaliacao, link_cardapio, meta_fidelidade, premio, cardapio, logo_path, foto_path, horarios")
    .single();
  if (error) throw error;
  return (
    <>
      <Imagens logo={urlImagem(data.logo_path)} foto={urlImagem(data.foto_path)} />
      <FormAjustes parte="dados" atual={data as Omit<Estabelecimento, "id" | "slug">} />
      <Horarios atual={data.horarios} />
      <Formulario acao={trocarSenha} titulo="Trocar senha" botao="Trocar senha" className="caixa secao">
        <label>
          Senha atual
          <CampoSenha name="atual" autoComplete="current-password" required />
        </label>
        <CamposDeSenhaNova />
      </Formulario>
    </>
  );
}
