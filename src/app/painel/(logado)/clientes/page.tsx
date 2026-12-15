import { headers } from "next/headers";
import Link from "next/link";
import Duplicados from "@/components/painel/Duplicados";
import Promocao from "@/components/painel/Promocao";
import { exigirEstabelecimento } from "@/lib/auth";
import { gruposDuplicados } from "@/lib/duplicados";
import { urlImagem } from "@/lib/imagem";
import { lerConfig } from "@/lib/whatsapp-envios";
import { aniversario, data, telefone, todas, type LinhaCliente } from "@/lib/painel-dados";

export const maxDuration = 60; // o envio automático de promoção roda como ação desta página
const POR_PAGINA = 50;
type Props = { searchParams: Promise<{ q?: string; promo?: string; p?: string }> };

export default async function Clientes({ searchParams }: Props) {
  const { banco, estabelecimentoId } = await exigirEstabelecimento();
  const whats = await lerConfig(estabelecimentoId);
  const { q = "", promo, p } = await searchParams;
  const pagina = Math.max(1, Math.floor(Number(p)) || 1);
  const busca = q.trim().slice(0, 80);

  let consulta = banco.from("painel_clientes").select("*", { count: "exact" });
  if (busca) {
    // Só números e pontuação de telefone: procura no WhatsApp; senão, no nome.
    const digitos = busca.replace(/\D/g, "");
    consulta =
      /^[\d\s()+-]+$/.test(busca) && digitos
        ? consulta.like("whatsapp", `%${digitos}%`)
        : consulta.ilike("nome", `%${busca.replace(/[\\%_]/g, "\\$&")}%`);
  }
  if (promo) consulta = consulta.eq("aceita_promocoes", true);
  const { data: linhas, count, error } = await consulta
    .order("ultima_visita", { ascending: false, nullsFirst: false })
    .order("criado_em", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  // PGRST103: página além do fim.
  if (error && error.code !== "PGRST103") throw error;
  const clientes = (linhas ?? []) as LinhaCliente[];
  const total = count ?? 0;

  // Cartela atual = carimbos depois do último resgate; cartelas preenchidas = resgates.
  const ids = clientes.map((c) => c.id);
  type Marca = { cliente_id: string; criado_em: string };
  const [{ data: est }, carimbos, resgates] = await Promise.all([
    banco.from("estabelecimentos").select("meta_fidelidade").maybeSingle(),
    ids.length ? todas<Marca>((de, ate) => banco.from("carimbos").select("cliente_id, criado_em").in("cliente_id", ids).order("id").range(de, ate)) : [],
    ids.length ? todas<Marca>((de, ate) => banco.from("resgates").select("cliente_id, criado_em").in("cliente_id", ids).order("id").range(de, ate)) : [],
  ]);
  const meta = est?.meta_fidelidade as number | undefined;
  const ultimoResgate = new Map<string, number>();
  const preenchidas = new Map<string, number>();
  for (const r of resgates) {
    preenchidas.set(r.cliente_id, (preenchidas.get(r.cliente_id) ?? 0) + 1);
    ultimoResgate.set(r.cliente_id, Math.max(ultimoResgate.get(r.cliente_id) ?? 0, Date.parse(r.criado_em)));
  }
  const naCartela = new Map<string, number>();
  for (const k of carimbos) {
    if (Date.parse(k.criado_em) > (ultimoResgate.get(k.cliente_id) ?? 0)) naCartela.set(k.cliente_id, (naCartela.get(k.cliente_id) ?? 0) + 1);
  }

  const promo_ = await banco.from("promocoes").select("id, mensagem, imagem_path").order("criado_em", { ascending: false }).limit(1).maybeSingle();
  if (promo_.error) throw promo_.error;
  const recente = promo_.data;
  let atual = null;
  let destinatarios: { id: string; nome: string; whatsapp: string; enviado: boolean }[] = [];
  if (recente) {
    const cabecalho = await headers();
    const host = cabecalho.get("x-forwarded-host") ?? cabecalho.get("host");
    const protocolo = cabecalho.get("x-forwarded-proto") ?? "https";
    atual = { id: recente.id, mensagem: recente.mensagem, imagem: urlImagem(recente.imagem_path)!, endereco: `${protocolo}://${host}/p/${recente.id}` };
    const [aceitaram, envios] = await Promise.all([
      todas<{ id: string; nome: string; whatsapp: string }>((de, ate) =>
        banco.from("clientes").select("id, nome, whatsapp").eq("aceita_promocoes", true).order("nome").order("id").range(de, ate),
      ),
      todas<{ cliente_id: string }>((de, ate) =>
        banco.from("promocao_envios").select("cliente_id").eq("promocao_id", recente.id).order("cliente_id").range(de, ate),
      ),
    ]);
    const abertos = new Set(envios.map((e) => e.cliente_id));
    destinatarios = aceitaram.map((c) => ({ ...c, enviado: abertos.has(c.id) }));
  }

  // Todos os que têm aniversário (o RLS já limita ao restaurante de quem está logado).
  const comAniversario = await todas<LinhaCliente>((de, ate) =>
    banco.from("painel_clientes").select("*").not("aniversario_dia", "is", null).order("id").range(de, ate),
  );
  const duplicados = gruposDuplicados(comAniversario).map((grupo) =>
    grupo.map((c) => ({ id: c.id, nome: c.nome, whatsapp: telefone(c.whatsapp), visitas: c.visitas, carimbos: c.carimbos_total, ultimaVisita: data(c.ultima_visita) || "—" })),
  );

  const link = (n: number) => `/painel/clientes?${new URLSearchParams({ q: busca, ...(promo && { promo }), p: String(n) })}`;

  return (
    <>
      <Promocao atual={atual} destinatarios={destinatarios} automatico={!!whats?.ativo && whats.envia_promocoes} />

      <Duplicados grupos={duplicados} />

      <h2>Clientes</h2>
      <form className="linha filtros">
        <input type="search" name="q" defaultValue={busca} placeholder="Nome ou WhatsApp" aria-label="Buscar" />
        <label>
          <input type="checkbox" name="promo" value="1" defaultChecked={!!promo} /> Aceitam promoções
        </label>
        <button className="acao">Buscar</button>
      </form>
      <p className="suave">
        {total} {total === 1 ? "cliente" : "clientes"}
      </p>
      <div className="caixa rolagem">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>WhatsApp</th>
              <th>Aniversário</th>
              <th>Promoções</th>
              <th className="num">Visitas</th>
              <th className="num">Cartela atual</th>
              <th className="num">Cartelas preenchidas</th>
              <th>Última visita</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.id}>
                <td>{c.nome}</td>
                <td>
                  <span className="fone">
                    {telefone(c.whatsapp)}
                    <a className="zap" href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noopener" aria-label={`Abrir WhatsApp de ${c.nome}`} title="Abrir WhatsApp">
                      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2c.1.2.1.4 0 .6l-.4.6c-.2.2-.3.4-.1.7.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.7-.1l.9-1.1c.2-.3.4-.2.7-.1l2 .9c.3.1.5.2.5.4.1.1.1.7-.1 1.3z" />
                      </svg>
                    </a>
                  </span>
                </td>
                <td>{aniversario(c) || "—"}</td>
                <td>{c.aceita_promocoes ? "Sim" : "Não"}</td>
                <td className="num">{c.visitas}</td>
                <td className="num">
                  {naCartela.get(c.id) ?? 0}
                  {meta ? ` / ${meta}` : ""}
                </td>
                <td className="num">{preenchidas.get(c.id) ?? 0}</td>
                <td>{data(c.ultima_visita) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="suave">Visita = dia em que o cliente encostou o celular (ou leu o QR code) já reconhecido. Cartela atual = carimbos desde o último prêmio resgatado; cartelas preenchidas = prêmios já resgatados.</p>
      <div className="linha">
        {pagina > 1 && (
          <Link className="acao" href={link(pagina - 1)}>
            Anterior
          </Link>
        )}
        {pagina * POR_PAGINA < total && (
          <Link className="acao" href={link(pagina + 1)}>
            Próxima
          </Link>
        )}
      </div>

      <h2>Exportar</h2>
      <div className="linha">
        <a className="acao principal" href="/painel/exportar?so=promocoes" download>
          Só quem aceitou promoções
        </a>
        <a className="acao" href="/painel/exportar" download>
          Todos os clientes
        </a>
      </div>
      <p className="suave">Mensagens de promoção só podem ir para quem aceitou (LGPD).</p>
    </>
  );
}
