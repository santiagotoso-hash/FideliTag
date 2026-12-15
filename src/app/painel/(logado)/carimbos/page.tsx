import PedidosAoVivo from "@/components/PedidosAoVivo";
import Resgate from "@/components/Resgate";
import { exigirEstabelecimento } from "@/lib/auth";
import { quando, todas } from "@/lib/painel-dados";
import { resumirCarimbos, type PedidoDoRelatorio } from "@/lib/relatorio";

export default async function Carimbos() {
  const { banco } = await exigirEstabelecimento();
  const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [bar, garcons, pedidos] = await Promise.all([
    banco.from("estabelecimentos").select("slug, premio, meta_fidelidade").single(),
    banco.from("garcons").select("id, nome"),
    todas<PedidoDoRelatorio>((de, ate) =>
      banco
        .from("pedidos_carimbo")
        .select("status, criado_em, expira_em, decidido_por, cliente_id, tags_tentadas, clientes(nome)")
        .gte("criado_em", desde)
        .order("criado_em", { ascending: false })
        .range(de, ate),
    ),
  ]);
  if (bar.error) throw bar.error;
  if (garcons.error) throw garcons.error;

  const nomes = new Map<string, string>([["dono", "Dono"], ["automatico", "Automático"], ...garcons.data.map((g) => [g.id, g.nome] as [string, string])]);
  const { porDia, porGarcom, alertas, falhos } = resumirCarimbos(pedidos, nomes);
  const { slug, premio, meta_fidelidade } = bar.data;

  return (
    <>
      <h2>Pedidos agora</h2>
      <PedidosAoVivo slug={slug} meta={meta_fidelidade} como="dono" />

      <h2>Resgatar prêmio</h2>
      <Resgate slug={slug} como="dono" premio={premio} />

      {alertas.length > 0 && (
        <>
          <h2>Atenção</h2>
          <ul className="caixa lista">
            {alertas.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </>
      )}

      <h2>Carimbos nos últimos 30 dias</h2>
      <div className="caixa campos">
        {(
          [
            ["Dia", porDia],
            ["Quem aprovou", porGarcom],
          ] as const
        ).map(([titulo, linhas]) => (
          <table key={titulo}>
            <thead>
              <tr>
                <th>{titulo}</th>
                <th className="num">Carimbos</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(([nome, total]) => (
                <tr key={nome}>
                  <td>{nome}</td>
                  <td className="num">{total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>

      <h2>Recusados e expirados</h2>
      <div className="caixa rolagem">
        {falhos.length === 0 ? (
          <p className="suave">Nenhum nos últimos 30 dias.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Quando</th>
                <th>Cliente</th>
                <th>Situação</th>
                <th>Quem decidiu</th>
              </tr>
            </thead>
            <tbody>
              {falhos.slice(0, 50).map((p, i) => (
                <tr key={i}>
                  <td>{quando(p.criado_em)}</td>
                  <td>{p.cliente}</td>
                  <td>{p.situacao}</td>
                  <td>{p.quem}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
