"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import QrEntrada from "@/components/fila/QrEntrada";
import { useTelaAcesa } from "@/lib/manter-tela";
import { alertar, liberarSom } from "@/lib/som";

type Grupo = {
  id: string;
  nome: string;
  pessoas: number;
  status: "pendente" | "aguardando" | "chamado";
  ausencias: number;
  entrou_em: string;
  tem_whatsapp: boolean;
  chamado_em: string | null;
  prazo_em: string | null;
  extra_usado: boolean | null;
  visto_em: string | null;
  vindo_em: string | null;
};
type Painel = { agora: string; aberta: boolean; ausencias_limite: number; codigo: string | null; extra_min: number; whatsapp: boolean; grupos: Grupo[] };

const MENSAGENS: Record<string, string> = {
  mudou: "Esse grupo já mudou. A lista foi atualizada.",
  ja_usado: "O tempo extra já foi usado nesta chamada.",
  tarde: "Não dá mais para desfazer.",
  ja_na_fila: "Esse WhatsApp já está na fila.",
  nao_encontrado: "Grupo não encontrado.",
  fechada: "A fila está fechada. Abra para cadastrar.",
  invalido: "Confira os dados (veja o número de pessoas).",
};
const DESFAZIVEIS: Record<string, string> = { chegou: "Chegou", nao_veio: "Não veio", remover: "Removido" };
const pessoasDe = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;

const relogio = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Painel da fila, usado pelo garçom e pelo dono. Consulta a cada 3 s. */
export default function PainelFila({ slug, como, qr }: { slug: string; como: "garcom" | "dono"; qr?: boolean }) {
  const [painel, setPainel] = useState<Painel | null>(null);
  const [agora, setAgora] = useState(0);
  const [aviso, setAviso] = useState("");
  const [vagas, setVagas] = useState("");
  const [desfazer, setDesfazer] = useState<{ id: string; texto: string } | null>(null);
  const [mantidos, setMantidos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const diferenca = useRef(0);
  const [som, setSom] = useState(false);
  const avisados = useRef(new Set<string>());
  const url = `/api/fila/painel?slug=${slug}&como=${como}`;

  const atualizar = useCallback(async () => {
    try {
      const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (r.status === 401) return setAviso("Sua sessão terminou. Atualize a página e entre de novo.");
      if (r.status === 403) return setAviso("A fila não está disponível para este restaurante.");
      if (!r.ok) throw new Error(String(r.status));
      const novo = (await r.json()) as Painel;
      diferenca.current = Date.parse(novo.agora) - Date.now();
      setAgora(Date.parse(novo.agora));
      setPainel(novo);
      setAviso((a) => (a.startsWith("Sem conexão") ? "" : a));
    } catch {
      setAviso("Sem conexão. Tentando de novo…");
    }
  }, [url]);

  useEffect(() => {
    atualizar();
    const consulta = setInterval(atualizar, 3000);
    const tique = setInterval(() => setAgora(Date.now() + diferenca.current), 1000);
    return () => {
      clearInterval(consulta);
      clearInterval(tique);
    };
  }, [atualizar]);

  useEffect(() => {
    if (!desfazer) return;
    const some = setTimeout(() => setDesfazer(null), 8000);
    return () => clearTimeout(some);
  }, [desfazer]);

  useTelaAcesa(som);

  // Um alerta quando cada prazo vence (o +3 min cria um prazo novo).
  useEffect(() => {
    let novo = false;
    for (const g of painel?.grupos ?? []) {
      const chave = `${g.id}:${g.prazo_em}`;
      if (g.prazo_em && Date.parse(g.prazo_em) <= agora && !avisados.current.has(chave)) {
        avisados.current.add(chave);
        novo = true;
      }
    }
    if (novo) alertar();
  }, [painel, agora]);

  // Alerta quando chega alguém para confirmar.
  useEffect(() => {
    let novo = false;
    for (const g of painel?.grupos ?? []) {
      if (g.status === "pendente" && !avisados.current.has(g.id)) {
        avisados.current.add(g.id);
        novo = true;
      }
    }
    if (novo) alertar();
  }, [painel]);

  const enviar = async (corpo: Record<string, string>) => {
    setOcupado(true);
    setAviso("");
    let ok = false;
    try {
      const r = await fetch(url, { method: "POST", body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) });
      const { resultado, erro } = await r.json();
      ok = resultado === "ok";
      if (!ok) setAviso(MENSAGENS[resultado] ?? erro ?? "Não deu certo. Tente de novo.");
    } catch {
      setAviso("Sem conexão. Confira a lista antes de repetir.");
    }
    await atualizar();
    setOcupado(false);
    return ok;
  };

  const agir = async (g: Grupo, acao: string) => {
    setDesfazer(null);
    if ((await enviar({ acao, id: g.id })) && DESFAZIVEIS[acao]) setDesfazer({ id: g.id, texto: `${g.nome}: ${DESFAZIVEIS[acao]}` });
  };

  const whatsapp = async (g: Grupo) => {
    // A janela abre já no toque; depois da resposta o navegador bloquearia.
    const janela = window.open("", "_blank");
    setAviso("");
    try {
      const r = await fetch(url, { method: "POST", body: JSON.stringify({ acao: "whatsapp", id: g.id }), signal: AbortSignal.timeout(8000) });
      const { url: destino, erro } = await r.json();
      if (!destino) {
        janela?.close();
        return setAviso(erro ?? "Não deu para abrir o WhatsApp.");
      }
      if (janela) {
        janela.opener = null;
        janela.location.href = destino;
      } else window.location.href = destino;
    } catch {
      janela?.close();
      setAviso("Sem conexão. Tente de novo.");
    }
  };

  const cadastrar = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const campos = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]));
    if (await enviar({ acao: "manual", ...campos })) form.reset();
  };

  if (!painel) return <p className="suave">{aviso || "Carregando a fila…"}</p>;

  const chamados = painel.grupos.filter((g) => g.status === "chamado").length;
  const pendentes = painel.grupos.filter((g) => g.status === "pendente");
  const aguardando = painel.grupos.length - chamados - pendentes.length;
  const lugares = Number(vagas);
  // Só destaca: quem chama é o funcionário.
  const cabe = lugares > 0 ? painel.grupos.find((g) => g.status === "aguardando" && g.pessoas <= lugares)?.id : undefined;

  return (
    <div className="espera">
      {!som && (
        <button
          type="button"
          className="acao ligar-som"
          onClick={() => {
            liberarSom();
            alertar();
            setSom(true);
          }}
        >
          Ativar som dos alertas
        </button>
      )}
      <div className="caixa linha">
        <b>{painel.aberta ? "Fila aberta" : "Fila fechada"}</b>
        <span className="suave">
          {aguardando} aguardando · {chamados} chamados
        </span>
        <button className="acao principal" disabled={ocupado} onClick={() => enviar({ acao: painel.aberta ? "fechar" : "abrir" })}>
          {painel.aberta ? "Fechar a fila" : "Abrir a fila"}
        </button>
        {!painel.aberta && painel.grupos.length > 0 && (
          <button className="acao" disabled={ocupado} onClick={() => confirm("Encerrar todos os grupos da fila? Não dá para desfazer.") && enviar({ acao: "encerrar" })}>
            Encerrar todos
          </button>
        )}
        {painel.codigo && (
          <span>
            Código do dia: <b>{painel.codigo}</b>
          </span>
        )}
      </div>

      <label className="vagas">
        Mesa para quantas pessoas?
        <input className="curto" inputMode="numeric" value={vagas} maxLength={2} onChange={(ev) => setVagas(ev.target.value.replace(/\D/g, ""))} />
      </label>
      {lugares > 0 && !cabe && <p className="suave">Nenhum grupo aguardando cabe em {lugares} lugares.</p>}

      <p className="erro" role="status">
        {aviso}
      </p>
      {painel.grupos.length === 0 && <p className="suave">Ninguém na fila.</p>}

      {pendentes.length > 0 && <h2>Para confirmar ({pendentes.length})</h2>}
      {pendentes.map((g) => (
        <article key={g.id} className="grupo pendente">
          <b className="quem">{g.nome}</b>
          <p>
            {pessoasDe(g.pessoas)} · pediu há {Math.max(0, Math.floor((agora - Date.parse(g.entrou_em)) / 60_000))} min
          </p>
          <div className="acoes">
            <button className="ir" disabled={ocupado} onClick={() => agir(g, "confirmar")}>
              Confirmar
            </button>
            <button className="tirar" disabled={ocupado} onClick={() => agir(g, "remover")}>
              Recusar
            </button>
          </div>
        </article>
      ))}
      {pendentes.length > 0 && painel.grupos.length > pendentes.length && <h2>Na fila</h2>}

      {painel.grupos.filter((g) => g.status !== "pendente").map((g) => {
        const chamado = g.status === "chamado";
        const restante = chamado ? Date.parse(g.prazo_em!) - agora : 0;
        const vencido = chamado && restante <= 0;
        const sugerir = g.ausencias >= painel.ausencias_limite && !mantidos.includes(`${g.id}:${g.ausencias}`);
        const sinal = g.vindo_em ? "Está vindo" : g.visto_em ? "Visto" : agora - Date.parse(g.chamado_em ?? painel.agora) > 15_000 ? "Sem sinal" : "Avisando…";
        const posicao = chamado ? null : painel.grupos.filter((x) => x.status === "aguardando").indexOf(g) + 1;
        return (
          <article key={g.id} className={`grupo${chamado ? " chamado" : ""}${vencido ? " vencido" : ""}${g.id === cabe ? " cabe" : ""}`}>
            {g.id === cabe && <p className="selo">Primeiro que cabe na mesa</p>}
            <b className="quem">
              {posicao ? `${posicao}º ` : ""}
              {g.nome}
            </b>
            <p>
              {pessoasDe(g.pessoas)} · esperando há {Math.max(0, Math.floor((agora - Date.parse(g.entrou_em)) / 60_000))} min
              {g.ausencias > 0 && ` · ${g.ausencias} ${g.ausencias === 1 ? "ausência" : "ausências"}`}
              {!g.tem_whatsapp && " · sem celular"}
            </p>
            {chamado && (
              <p className="prazo">
                <b>{vencido ? "Prazo vencido" : relogio(restante)}</b>
                {g.tem_whatsapp && <span>{sinal}</span>}
              </p>
            )}
            {sugerir && (
              <div className="sugestao">
                <span>Já não veio {g.ausencias} vezes. Remover da fila?</span>
                <button className="acao" disabled={ocupado} onClick={() => agir(g, "remover")}>
                  Remover
                </button>
                <button className="acao" onClick={() => setMantidos([...mantidos, `${g.id}:${g.ausencias}`])}>
                  Manter
                </button>
              </div>
            )}
            <div className="acoes">
              {chamado ? (
                <>
                  <button className="ir" disabled={ocupado} onClick={() => agir(g, "chegou")}>
                    Chegou
                  </button>
                  <button disabled={ocupado || !!g.extra_usado} onClick={() => agir(g, "mais_tempo")}>
                    +{painel.extra_min} min
                  </button>
                  <button disabled={ocupado} onClick={() => agir(g, "nao_veio")}>
                    Não veio
                  </button>
                  {painel.whatsapp && g.tem_whatsapp && (
                    <button disabled={vencido} onClick={() => whatsapp(g)}>
                      Enviar WhatsApp
                    </button>
                  )}
                </>
              ) : (
                <button className="ir" disabled={ocupado} onClick={() => agir(g, "chamar")}>
                  Chamar
                </button>
              )}
              <button className="tirar" disabled={ocupado} onClick={() => agir(g, "remover")}>
                Remover
              </button>
            </div>
          </article>
        );
      })}

      {desfazer && (
        <div className="desfazer" role="status">
          <span>{desfazer.texto}</span>
          <button
            disabled={ocupado}
            onClick={async () => {
              const { id } = desfazer;
              setDesfazer(null);
              await enviar({ acao: "desfazer", id });
            }}
          >
            Desfazer
          </button>
        </div>
      )}

      <h2>Cadastrar quem está sem celular</h2>
      <form className="caixa campos" onSubmit={cadastrar}>
        <label>
          Nome
          <input name="nome" required minLength={2} maxLength={80} autoComplete="off" />
        </label>
        <label>
          Quantas pessoas?
          <input name="pessoas" required inputMode="numeric" maxLength={2} autoComplete="off" />
        </label>
        <label>
          WhatsApp (opcional)
          <input name="whatsapp" type="tel" autoComplete="off" />
        </label>
        <div className="linha">
          <button className="acao principal" disabled={ocupado || !painel.aberta}>
            Colocar na fila
          </button>
          {!painel.aberta && <span className="suave">Abra a fila para cadastrar.</span>}
        </div>
      </form>

      <p className="suave">
        Link para o cliente entrar na fila:{" "}
        <a href={`/e/${slug}/fila`} target="_blank">
          /e/{slug}/fila
        </a>
      </p>
      {qr && <QrEntrada slug={slug} />}
    </div>
  );
}
