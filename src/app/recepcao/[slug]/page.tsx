import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PainelFila from "@/components/fila/PainelFila";
import Formulario from "@/components/painel/Formulario";
import { garcomLogado } from "@/lib/ator";
import { buscarEstabelecimento } from "@/lib/dados";
import { configFila } from "@/lib/fila-servidor";
import { urlImagem } from "@/lib/imagem";
import { db } from "@/lib/supabase";
import { entrarGarcom, sairGarcom } from "../../garcom/actions";
import "../../painel/painel.css";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: "Recepção · Fila", manifest: `/recepcao/${slug}/manifest.webmanifest` };
}

/** Tela de quem organiza a entrada: só a fila. Mesmo login (nome e PIN) da equipe. */
export default async function Recepcao({ params }: Props) {
  const { slug } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar || !(await configFila(bar.id))) notFound();
  const pessoa = await garcomLogado(slug);
  const logo = urlImagem(bar.logo_path);
  // Sem logomarca cadastrada, fica o nome.
  const marca = logo ? <img className="marca-bar" src={logo} alt={bar.nome} /> : bar.nome;

  if (!pessoa) {
    const { data, error } = await db().from("garcons").select("id, nome").eq("estabelecimento_id", bar.id).eq("ativo", true).order("nome");
    if (error) throw error;
    return (
      <div className="painel">
        <Formulario acao={entrarGarcom} titulo="Recepção" botao="Entrar">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="destino" value="recepcao" />
          {logo && <img className="marca-bar entrada-marca" src={logo} alt={bar.nome} />}
          <label>
            Seu nome
            <select name="garcom" required defaultValue="">
              <option value="" disabled>
                Escolha
              </option>
              {data.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            PIN
            <input name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} required />
          </label>
          {data.length === 0 && <p className="suave">Ninguém cadastrado ainda. O dono cadastra a equipe em Equipe, no painel.</p>}
        </Formulario>
      </div>
    );
  }

  return (
    <div className="painel">
      <header className="barra">
        <div className="topo">
          <h1 className="com-marca">
            {marca}
            <span>Recepção</span>
          </h1>
          <span>{pessoa.nome}</span>
          <form action={sairGarcom}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="destino" value="recepcao" />
            <button>Sair</button>
          </form>
        </div>
      </header>
      <PainelFila slug={slug} como="garcom" qr />
    </div>
  );
}
