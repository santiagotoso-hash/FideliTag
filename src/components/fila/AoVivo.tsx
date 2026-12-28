"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Cardapio from "@/components/Cardapio";
import Folha from "@/components/Folha";
import Capa from "@/components/fila/Capa";
import RegrasFila, { type Regras } from "@/components/fila/RegrasFila";
import type { EstadoFila } from "@/lib/fila-servidor";
import { useTelaAcesa } from "@/lib/manter-tela";
import { alertar, liberarSom, somLiberado } from "@/lib/som";
import type { Categoria } from "@/lib/tipos";

type Props = { slug: string; token: string; nome: string; cardapio: Categoria[]; linkCardapio: string | null; inicial: EstadoFila; alerta: boolean; maxPessoas: number; regras?: Regras; logo: string | null; foto: string | null };

const relogio = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Página do cliente: consulta a própria entrada a cada 3 s. O prazo vem do servidor; o relógio do aparelho só exibe. */
export default function AoVivo({ slug, token, nome, cardapio, linkCardapio, inicial, alerta, maxPessoas, regras, logo, foto }: Props) {
  const [estado, setEstado] = useState(inicial);
  const [agora, setAgora] = useState(() => Date.parse(inicial.agora));
  const [semRede, setSemRede] = useState(false);
  const [encerrada, setEncerrada] = useState(false);
  const [menu, setMenu] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState("");
  const [mudo, setMudo] = useState(false);
  const [novas, setNovas] = useState<number | null>(null); // quantidade em edição
  const [salvando, setSalvando] = useState(false);
  const diferenca = useRef(0);
  const vista = useRef("");

  const enviar = useCallback(
    async (acao: "visto" | "vindo" | "desistir" | "pessoas", pessoas?: number) => {
      const r = await fetch(`/api/fila/c/${token}`, { method: "POST", body: JSON.stringify({ acao, pessoas }), signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(String(r.status));
    },
    [token],
  );

  const atualizar = useCallback(async () => {
    try {
      const r = await fetch(`/api/fila/c/${token}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (r.status === 404) return setEncerrada(true);
      if (!r.ok) throw new Error(String(r.status));
      const novo = (await r.json()) as EstadoFila;
      diferenca.current = Date.parse(novo.agora) - Date.now();
      setEstado(novo);
      setEncerrada(false);
      setSemRede(false);
      // "Visto" só conta com a página na tela.
      if (novo.chamada && vista.current !== novo.chamada.id && document.visibilityState === "visible") {
        const { id } = novo.chamada;
        // Se falhar, a próxima consulta tenta de novo; não é queda de conexão.
        await enviar("visto").then(() => (vista.current = id), () => {});
      }
    } catch {
      setSemRede(true);
    }
  }, [token, enviar]);

  useEffect(() => {
    diferenca.current = Date.parse(inicial.agora) - Date.now();
    atualizar();
    const consulta = setInterval(atualizar, 3000);
    const tique = setInterval(() => setAgora(Date.now() + diferenca.current), 1000);
    const voltou = () => document.visibilityState === "visible" && atualizar();
    document.addEventListener("visibilitychange", voltou);
    return () => {
      clearInterval(consulta);
      clearInterval(tique);
      document.removeEventListener("visibilitychange", voltou);
    };
  }, [atualizar, inicial.agora]);

  const agir = async (acao: "vindo" | "desistir") => {
    setErro("");
    try {
      await enviar(acao);
      setSaindo(false);
    } catch {
      setErro("Não deu certo. Tente de novo ou fale com a recepção.");
    }
    atualizar();
  };

  const salvarPessoas = async () => {
    if (novas === null) return;
    setErro("");
    setSalvando(true);
    try {
      await enviar("pessoas", novas);
      await atualizar();
      setNovas(null);
    } catch {
      setErro("Não deu certo. Tente de novo ou fale com a recepção.");
      atualizar();
    }
    setSalvando(false);
  };

  const { status, chamada, posicao } = estado;
  const ativo = status === "pendente" || status === "aguardando" || status === "chamado";
  const restante = chamada ? Date.parse(chamada.prazo_em) - agora : 0;
  const espera = Math.max(0, Math.floor((agora - Date.parse(estado.entrou_em)) / 60_000));

  useTelaAcesa(ativo);

  // Repete o alerta até o cliente responder ou o prazo acabar.
  const chamando = alerta && status === "chamado" && !!chamada && !chamada.vindo && restante > 0;
  useEffect(() => {
    if (!chamando) return;
    alertar();
    const repete = setInterval(alertar, 3000);
    return () => clearInterval(repete);
  }, [chamando, chamada?.id]);

  // Página reaberta: o navegador bloqueia o áudio até um toque.
  useEffect(() => setMudo(!somLiberado()), [agora]);

  const mudarPessoas =
    novas === null ? (
      <button className="skip" onClick={() => setNovas(estado.pessoas)}>
        Mudar a quantidade de pessoas
      </button>
    ) : (
      <div className="pessoas">
        <p>Quantas pessoas?</p>
        <div className="contador">
          <button type="button" aria-label="Menos uma pessoa" disabled={novas <= 1} onClick={() => setNovas(novas - 1)}>
            −
          </button>
          <output aria-live="polite">{novas}</output>
          <button type="button" aria-label="Mais uma pessoa" disabled={novas >= maxPessoas} onClick={() => setNovas(novas + 1)}>
            +
          </button>
        </div>
        <button className="gbtn" disabled={salvando} onClick={salvarPessoas}>
          {salvando ? "Salvando…" : "Salvar"}
        </button>
        <button className="gsec" onClick={() => setNovas(null)}>
          Cancelar
        </button>
      </div>
    );

  const sair = saindo ? (
    <div className="confirmar">
      <p>Sair mesmo da fila? Você perde o seu lugar.</p>
      <button className="gbtn" onClick={() => setSaindo(false)}>
        Continuar na fila
      </button>
      <button className="gsec" onClick={() => agir("desistir")}>
        Sim, sair
      </button>
    </div>
  ) : (
    <button className="gsec" onClick={() => setSaindo(true)}>
      {status === "chamado" ? "Desistir" : "Sair da fila"}
    </button>
  );

  return (
    <main className={`gate vivo${chamando ? " piscando" : ""}${status === "chamado" && chamada?.vindo && restante > 0 ? " indo" : ""}`}>
      <div className="gbox">
        <Capa foto={foto} logo={logo} nome={nome} />
        {semRede && (
          <p className="semrede" role="status">
            Sem conexão. Tentando reconectar…
          </p>
        )}
        {alerta && ativo && mudo && !encerrada && (
          <button
            className="gsec"
            onClick={() => {
              liberarSom();
              alertar();
              setMudo(false);
            }}
          >
            Ativar som
          </button>
        )}
        <div className="fase" key={encerrada ? "encerrada" : status === "chamado" && restante <= 0 ? "vencido" : status}>
        {encerrada ? (
          <>
            <h1>{nome}</h1>
            <p>A fila não está disponível. Fale com a recepção.</p>
          </>
        ) : status === "chamado" && chamada ? (
          <div role="alert">
            {restante > 0 ? (
              <>
                <h1>Sua mesa está pronta!</h1>
                <p>Chegue à recepção em</p>
                <p className="grande">{relogio(restante)}</p>
              </>
            ) : (
              <>
                <h1>Seu tempo acabou.</h1>
                <p>Fale com a recepção.</p>
              </>
            )}
            {chamada.vindo ? (
              <p>Avisamos a recepção que você está indo.</p>
            ) : (
              <button className="gbtn" onClick={() => agir("vindo")}>
                Estou indo
              </button>
            )}
            {sair}
          </div>
        ) : status === "pendente" ? (
          <div role="status">
            <p>{nome}</p>
            <h1>Falta a recepção confirmar</h1>
            <p>Avise a recepção que você chegou. Seu lugar conta a partir do horário do cadastro.</p>
            <p>Grupo de {estado.pessoas}</p>
            {mudarPessoas}
            <p>
              <b>Mantenha esta página aberta.</b>
            </p>
            {sair}
          </div>
        ) : status === "aguardando" ? (
          <>
            <p>{nome}</p>
            {estado.ausencias > 0 ? <h1>Você não chegou a tempo e agora é o {posicao}º da fila</h1> : <h1>{posicao === 1 ? "Você é o próximo!" : "Sua posição"}</h1>}
            {(posicao !== 1 || estado.ausencias > 0) && <p className="grande">{posicao}º</p>}
            <p>
              Grupo de {estado.pessoas} · {espera === 0 ? "chegou agora" : `esperando há ${espera} min`}
            </p>
            {mudarPessoas}
            <p>
              <b>Mantenha esta página aberta para ser avisado.</b>
            </p>
            {linkCardapio ? (
              <a className="gbtn" href={linkCardapio} target="_blank" rel="noopener">
                Ver o cardápio
              </a>
            ) : (
              <button className="gbtn" onClick={() => setMenu(true)}>
                Ver o cardápio
              </button>
            )}
            {sair}
          </>
        ) : (
          <>
            <h1>{status === "sentado" ? "Bom apetite!" : status === "desistiu" ? "Você saiu da fila" : "Você não está mais na fila"}</h1>
            {status === "removido" && <p>Se foi engano, fale com a recepção.</p>}
          </>
        )}
        </div>
        {regras && !encerrada && (status === "pendente" || status === "aguardando") && <RegrasFila token={token} regras={regras} />}
        <p className="err" role="alert">
          {erro}
        </p>
        {!ativo && !encerrada && (
          <Link className="skip" href={`/e/${slug}/fila`}>
            Entrar na fila de novo
          </Link>
        )}
      </div>
      {menu && status === "aguardando" && (
        <Folha titulo="Cardápio" aoFechar={() => setMenu(false)} metade>
          <Cardapio categorias={cardapio} />
        </Folha>
      )}
    </main>
  );
}
