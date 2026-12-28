import FormAjustes from "@/components/painel/FormAjustes";
import ModoCarimbo from "@/components/painel/ModoCarimbo";
import { exigirEstabelecimento } from "@/lib/auth";
import { definirModoCarimbo } from "../../actions";
import type { Estabelecimento } from "@/lib/tipos";

export default async function Cardapio() {
  const { banco } = await exigirEstabelecimento();
  const { data, error } = await banco
    .from("estabelecimentos")
    .select("nome, slogan, instagram, whatsapp, link_avaliacao, link_cardapio, meta_fidelidade, premio, cardapio, carimbo_automatico")
    .single();
  if (error) throw error;
  return (
    <>
      <ModoCarimbo automatico={data.carimbo_automatico} acao={definirModoCarimbo} />
      <FormAjustes parte="cardapio" atual={data as unknown as Omit<Estabelecimento, "id" | "slug">} />
    </>
  );
}
