import Link from "next/link";
import { Horas, PorLocal } from "@/components/painel/Barras";
import { exigirEstabelecimento } from "@/lib/auth";
import { aniversariantes, hojeEmSaoPaulo, semana } from "@/lib/painel";
import { aniversario, telefone, todas, type LinhaCliente } from "@/lib/painel-dados";

const PERIODOS = [7, 30, 90];

export default async function VisaoGeral({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { banco } = await exigirEstabelecimento();
  const pedido = Number((await searchParams).dias);
  const dias = PERIODOS.includes(pedido) ? pedido : 30;

  const hoje = hojeEmSaoPaulo();
  const meses = [...new Set(semana(hoje).map((d) => d.mes))];
  const doMes = await todas<LinhaCliente>((de, ate) =>
    banco.from("painel_clientes").select("*").in("aniversario_mes", meses).order("id").range(de, ate),
  );
  const festa = aniversariantes(doMes, hoje);

  const toques = await banco.rpc("painel_toques", { p_dias: dias });
  if (toques.error) throw toques.error;
  const linhas = toques.data as { tipo: string; mesa_numero: number | null; hora: number; total: number }[];

  const locais = new Map<string, { nome: string; ordem: number; total: number }>();
  const horas = Array<number>(24).fill(0);
  for (const l of linhas) {
    const nome = l.tipo === "balcao" ? "Balcão" : `Mesa ${l.mesa_numero}`;
    const local = locais.get(nome) ?? { nome, ordem: l.mesa_numero ?? 0, total: 0 };
    local.total += l.total;
    locais.set(nome, local);
    horas[l.hora] += l.total;
  }

  return (
    <>
      <h2>Aniversariantes da semana</h2>
      <div className="caixa">
        {festa.length === 0 ? (
          <p className="suave">Ninguém faz aniversário nos próximos 7 dias.</p>
        ) : (
          <ul className="lista">
            {festa.map((c) => (
              <li key={c.id}>
                <span>
                  <b>{c.nome}</b> · {aniversario(c)} {c.daqui === 0 ? "(hoje)" : c.daqui === 1 ? "(amanhã)" : ""}
                </span>
                {/* Só quem consentiu pode receber mensagem. */}
                {c.aceita_promocoes ? (
                  <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noopener">
                    {telefone(c.whatsapp)} · abrir WhatsApp
                  </a>
                ) : (
                  <span className="suave">não aceitou promoções</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <h2>Toques nas mesas e no balcão</h2>
      <div className="linha" role="group" aria-label="Período">
        {PERIODOS.map((p) => (
          <Link key={p} className={p === dias ? "acao principal" : "acao"} aria-current={p === dias || undefined} href={`/painel?dias=${p}`}>
            {p} dias
          </Link>
        ))}
      </div>
      {linhas.length === 0 ? (
        <p className="caixa suave">Nenhum toque nesse período.</p>
      ) : (
        <>
          <h2>Por local</h2>
          <div className="caixa">
            <PorLocal locais={[...locais.values()].sort((a, b) => a.ordem - b.ordem)} />
          </div>
          <h2>Por horário</h2>
          <div className="caixa">
            <Horas totais={horas} />
          </div>
        </>
      )}
      <p className="suave">Conta toques NFC e leituras de QR code; link salvo e reaberto não entra.</p>
    </>
  );
}
