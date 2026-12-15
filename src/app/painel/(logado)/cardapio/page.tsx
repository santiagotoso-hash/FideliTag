import FormAjustes from "@/components/painel/FormAjustes";
import { exigirEstabelecimento } from "@/lib/auth";
import type { Estabelecimento } from "@/lib/tipos";

export default async function Cardapio() {
  const { banco } = await exigirEstabelecimento();
  const { data, error } = await banco
    .from("estabelecimentos")
    .select("nome, slogan, instagram, whatsapp, link_avaliacao, meta_fidelidade, premio, cardapio")
    .single();
  if (error) throw error;
  return <FormAjustes parte="cardapio" atual={data as Omit<Estabelecimento, "id" | "slug">} />;
}
