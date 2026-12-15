import MarcarVistos from "@/components/painel/MarcarVistos";
import { exigirEstabelecimento } from "@/lib/auth";
import { quando, telefone } from "@/lib/painel-dados";
import { db } from "@/lib/supabase";

type Linha = { id: string; cliente_nome: string; whatsapp: string | null; premio: string | null; criado_em: string };

export default async function Avisos() {
  const { banco, userId } = await exigirEstabelecimento();
  const [{ data, error }, { data: visto }] = await Promise.all([
    banco.from("avisos").select("id, cliente_nome, whatsapp, premio, criado_em").order("criado_em", { ascending: false }).limit(50),
    db().from("avisos_visto").select("visto_em").eq("user_id", userId).maybeSingle(),
  ]);
  if (error) throw error;
  const avisos = (data ?? []) as Linha[];
  const limite = visto?.visto_em ?? "1970-01-01T00:00:00Z";

  return (
    <>
      <MarcarVistos />
      <h2>Avisos</h2>
      <p className="suave">Quando um cliente completa a cartela fidelidade, o aviso aparece aqui para o dono e para os supervisores. Ele ainda precisa resgatar o prêmio com o garçom.</p>
      {avisos.length === 0 ? (
        <div className="caixa">
          <p className="suave">Nenhum aviso ainda.</p>
        </div>
      ) : (
        <ul className="caixa lista avisos">
          {avisos.map((a) => (
            <li key={a.id} className={a.criado_em > limite ? "novo" : undefined}>
              <span>
                <b>{a.cliente_nome}</b> completou a cartela{a.premio ? ` · prêmio: ${a.premio}` : ""}
                <br />
                <span className="suave">
                  {quando(a.criado_em)}
                  {a.whatsapp ? ` · ${telefone(a.whatsapp)}` : ""}
                </span>
              </span>
              {a.whatsapp && (
                <a className="acao" href={`https://wa.me/${a.whatsapp}`} target="_blank" rel="noopener">
                  Abrir WhatsApp
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
