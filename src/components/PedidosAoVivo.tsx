"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Pedido = {
  id: string;
  nome: string;
  final: string;
  mesa: number | null;
  chaveiro: string;
  semNfc: boolean;
  carimbos: number;
  expiraEm: string;
};

const MENSAGENS: Record<string, string> = {
  aprovado: "Carimbo registrado.",
  recusado: "Pedido recusado.",
  expirado: "Esse pedido expirou.",
  ja_decidido: "Esse pedido já tinha sido decidido.",
  ja_carimbado: "Esse cliente já carimbou hoje.",
};

/** Lista os pedidos de carimbo (consulta a cada 2 s). Usada pelo garçom e pelo dono. */
export default function PedidosAoVivo({ slug, meta, como }: { slug: string; meta: number; como: "garcom" | "dono" }) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [aviso, setAviso] = useState("");
  const [som, setSom] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const vistos = useRef<Set<string> | null>(null);
  const consulta = `slug=${slug}&como=${como}`;

  const alertar = useCallback(() => {
    navigator.vibrate?.([300, 150, 300]);
    const ctx = audio.current;
    if (!ctx) return;
    [0, 0.25].forEach((atraso) => {
      const nota = ctx.createOscillator();
      const volume = ctx.createGain();
      nota.frequency.value = 880;
      volume.gain.setValueAtTime(0.3, ctx.currentTime + atraso);
      volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + atraso + 0.2);
      nota.connect(volume).connect(ctx.destination);
      nota.start(ctx.currentTime + atraso);
      nota.stop(ctx.currentTime + atraso + 0.2);
    });
  }, []);

  // O aviso de uma decisão some sozinho; o de sessão encerrada fica.
  useEffect(() => {
    if (!aviso || aviso.startsWith("Sua sessão")) return;
    const some = setTimeout(() => setAviso(""), 4000);
    return () => clearTimeout(some);
  }, [aviso]);

  const atualizar = useCallback(async () => {
    try {
      const r = await fetch(`/api/pedidos?${consulta}`, { cache: "no-store" });
      if (r.status === 401) return setAviso("Sua sessão terminou. Atualize a página e entre de novo.");
      if (!r.ok) return;
      const { pedidos: lista } = (await r.json()) as { pedidos: Pedido[] };
      if (lista.some((p) => !(vistos.current ?? new Set()).has(p.id))) alertar();
      vistos.current = new Set(lista.map((p) => p.id));
      setPedidos(lista);
    } catch {
      // sem sinal: a próxima consulta tenta de novo
    }
  }, [consulta, alertar]);

  useEffect(() => {
    atualizar();
    const relogio = setInterval(atualizar, 2000);
    return () => clearInterval(relogio);
  }, [atualizar]);

  const decidir = async (id: string, acao: "aprovar" | "recusar") => {
    setPedidos((l) => l.filter((p) => p.id !== id));
    try {
      const r = await fetch(`/api/pedidos/${id}/${acao}?${consulta}`, { method: "POST" });
      const { resultado, erro } = await r.json();
      setAviso(MENSAGENS[resultado] ?? erro ?? "Não deu certo. Tente de novo.");
    } catch {
      setAviso("Sem conexão. Tente de novo.");
    }
    atualizar();
  };

  const ligarSom = async () => {
    audio.current = new AudioContext();
    setSom(true);
    alertar();
    // Mantém a tela acesa durante o turno, quando o aparelho permite.
    try {
      await navigator.wakeLock?.request("screen");
    } catch {}
  };

  return (
    <div className="pedidos">
      {!som && (
        <button type="button" className="acao principal ligar" onClick={ligarSom}>
          Ativar som e vibração
        </button>
      )}
      <p className={aviso === MENSAGENS.aprovado ? "certo" : "neutro"} role="status">
        {aviso}
      </p>
      {pedidos.length === 0 && <p className="suave">Nenhum pedido agora. Deixe esta tela aberta.</p>}
      {pedidos.map((p) => (
        <article className="pedido" key={p.id}>
          <b className="quem">{p.nome}</b>
          <p>
            WhatsApp final <b>{p.final}</b> · {p.mesa ? `Mesa ${p.mesa} · ` : ""}
            {p.carimbos} de {meta} carimbos · chaveiro {p.chaveiro}
          </p>
          {p.semNfc && <p className="suave">Digitou o código (sem NFC): confira se o cliente está aí.</p>}
          <div className="botoes">
            <button type="button" className="aprovar" onClick={() => decidir(p.id, "aprovar")}>
              Aprovar
            </button>
            <button type="button" className="recusar" onClick={() => decidir(p.id, "recusar")}>
              Recusar
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
