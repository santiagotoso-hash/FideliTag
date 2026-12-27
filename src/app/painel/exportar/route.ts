import { NextResponse, type NextRequest } from "next/server";
import { exigirEstabelecimento } from "@/lib/auth";
import { csv, hojeEmSaoPaulo } from "@/lib/painel";
import { aniversario, data, diaBR, quando, todas, type LinhaCliente } from "@/lib/painel-dados";

export async function GET(request: NextRequest) {
  const { banco } = await exigirEstabelecimento();
  const soPromocoes = request.nextUrl.searchParams.get("so") === "promocoes";

  const clientes = await todas<LinhaCliente>((de, ate) => {
    let consulta = banco.from("painel_clientes").select("*");
    if (soPromocoes) consulta = consulta.eq("aceita_promocoes", true);
    return consulta.order("nome").order("id").range(de, ate);
  });

  const arquivo = csv([
    ["Nome", "WhatsApp", "Aniversário", "Aceita promoções", "Consentimento em", "Visitas", "Última visita", "Carimbos", "Cadastro", "Datas das visitas"],
    ...clientes.map((c) => [
      c.nome,
      c.whatsapp,
      aniversario(c),
      c.aceita_promocoes ? "Sim" : "Não",
      quando(c.consentimento_em),
      c.visitas,
      quando(c.ultima_visita),
      c.carimbos_total,
      data(c.criado_em),
      c.datas_visitas.map(diaBR).join(" "),
    ]),
  ]);

  const { ano, mes, dia } = hojeEmSaoPaulo();
  const nome = `clientes${soPromocoes ? "-promocoes" : ""}-${ano}-${mes}-${dia}.csv`;
  return new NextResponse(arquivo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
