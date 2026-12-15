import ConfigWhatsapp from "@/components/painel/ConfigWhatsapp";
import { exigirEstabelecimento } from "@/lib/auth";
import { estadoPublico } from "@/lib/whatsapp-envios";
import { salvarWhatsapp, testarWhatsapp } from "../../whatsapp-actions";

export default async function Whatsapp() {
  const { estabelecimentoId } = await exigirEstabelecimento();
  return <ConfigWhatsapp estado={await estadoPublico(estabelecimentoId)} salvar={salvarWhatsapp} testar={testarWhatsapp} />;
}
