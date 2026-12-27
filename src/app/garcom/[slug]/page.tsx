import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Formulario from "@/components/painel/Formulario";
import PedidosAoVivo from "@/components/PedidosAoVivo";
import Resgate from "@/components/Resgate";
import { garcomLogado } from "@/lib/ator";
import { buscarEstabelecimento } from "@/lib/dados";
import { configFila } from "@/lib/fila-servidor";
import { db } from "@/lib/supabase";
import { entrarGarcom, sairGarcom } from "../actions";
import "../../painel/painel.css";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: "Pedidos de carimbo", manifest: `/garcom/${slug}/manifest.webmanifest` };
}

export default async function Garcom({ params }: Props) {
  const { slug } = await params;
  const bar = await buscarEstabelecimento(slug);
  if (!bar) notFound();
  const garcom = await garcomLogado(slug);

  if (!garcom) {
    const { data, error } = await db().from("garcons").select("id, nome").eq("estabelecimento_id", bar.id).eq("ativo", true).order("nome");
    if (error) throw error;
    return (
      <div className="painel">
        <Formulario acao={entrarGarcom} titulo={bar.nome} botao="Entrar">
          <input type="hidden" name="slug" value={slug} />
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
        </Formulario>
      </div>
    );
  }

  return (
    <div className="painel">
      <header className="barra">
        <div className="topo">
          <h1>{garcom.nome}</h1>
          {(await configFila(bar.id)) && <Link href={`/garcom/${slug}/fila`}>Fila</Link>}
          <Link href={`/garcom/${slug}/qrcodes`}>QR codes</Link>
          <form action={sairGarcom}>
            <input type="hidden" name="slug" value={slug} />
            <button>Sair</button>
          </form>
        </div>
      </header>
      <h2>Pedidos de carimbo</h2>
      <PedidosAoVivo slug={slug} meta={bar.meta_fidelidade} como="garcom" />
      <h2>Resgatar prêmio</h2>
      <Resgate slug={slug} como="garcom" premio={bar.premio} />
    </div>
  );
}
