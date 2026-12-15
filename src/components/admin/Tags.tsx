"use client";

import { criarMesas, salvarUid } from "@/app/admin/actions";
import { Mensagem, useAcao } from "./Uso";

type Tag = { id: string; tipo: "mesa" | "balcao"; mesa: number | null; link: string; gravar: string; uid: string | null; qr: string };

function LinhaTag({ t }: { t: Tag }) {
  const { retorno, aoEnviar, enviando } = useAcao(salvarUid, null);
  return (
    <li>
      <div className="chaveiro">
        <b>{t.tipo === "balcao" ? "Balcão" : `Mesa ${t.mesa}`}</b>
        <span className="suave">Link para gravar na tag:</span>
        <code>{t.gravar}</code>
        <details>
          <summary>QR code (só abre a página, não vale carimbo)</summary>
          <code>{t.link}</code>
          <div className="qr" dangerouslySetInnerHTML={{ __html: t.qr }} />
        </details>
      </div>
      <form className="linha" onSubmit={aoEnviar}>
        <input type="hidden" name="id" value={t.id} />
        <input className="medio" name="uid" defaultValue={t.uid ?? ""} placeholder="UID da tag (14 caracteres)" aria-label={`UID da tag`} maxLength={20} />
        <button className="acao" disabled={enviando}>
          Salvar UID
        </button>
        <Mensagem retorno={retorno} enviando={enviando} />
      </form>
    </li>
  );
}

export default function Tags({ estabelecimentoId, tags }: { estabelecimentoId: string; tags: Tag[] }) {
  const criar = useAcao(criarMesas, null);
  const mesas = tags.filter((t) => t.tipo === "mesa").length;
  return (
    <>
      <h2>Mesas e balcão</h2>
      <div className="caixa">
        <form className="linha" onSubmit={criar.aoEnviar}>
          <input type="hidden" name="id" value={estabelecimentoId} />
          <label className="marcar">
            Mesas ao todo
            <input className="curto" name="mesas" type="number" min={0} max={200} defaultValue={mesas} />
          </label>
          <label className="marcar">
            <input name="balcao" type="checkbox" defaultChecked={tags.some((t) => t.tipo === "balcao")} /> Tag do balcão
          </label>
          <button className="acao principal" disabled={criar.enviando}>
            Criar as que faltam
          </button>
          <Mensagem retorno={criar.retorno} enviando={criar.enviando} />
        </form>
        <p className="suave">Só cria o que falta; nunca apaga tag. Depois de gravar uma tag, cadastre o UID dela (o app NFC Tools mostra).</p>
        <ul className="lista">
          {tags.length === 0 && <li className="suave">Nenhuma tag ainda.</li>}
          {tags.map((t) => (
            <LinhaTag key={t.id} t={t} />
          ))}
        </ul>
      </div>
    </>
  );
}
