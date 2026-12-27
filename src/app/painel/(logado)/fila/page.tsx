import Link from "next/link";
import { notFound } from "next/navigation";
import PainelFila from "@/components/fila/PainelFila";
import { exigirEstabelecimento } from "@/lib/auth";
import { configFila } from "@/lib/fila-servidor";

export const metadata = { title: "Fila de espera" };

export default async function Fila() {
  const { banco, estabelecimentoId } = await exigirEstabelecimento();
  if (!(await configFila(estabelecimentoId))) notFound();
  const { data, error } = await banco.from("estabelecimentos").select("slug").single();
  if (error) throw error;
  return (
    <>
      <h2>Fila de espera</h2>
      <p>
        <Link href="/painel/fila/ajustes">Configurações e QR code da fila</Link>
      </p>
      <p className="suave">
        Para quem organiza a entrada, abra no celular ou tablet:{" "}
        <a href={`/recepcao/${data.slug}`} target="_blank">
          /recepcao/{data.slug}
        </a>{" "}
        (entra com nome e PIN cadastrados em Equipe).
      </p>
      <PainelFila slug={data.slug} como="dono" />
    </>
  );
}
