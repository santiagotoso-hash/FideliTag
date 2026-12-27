"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { nomeDeArquivo, type ItemQr } from "@/lib/qr";

const LADO = 1000;

/** PNG para imprimir: o QR com a legenda (ex.: "Mesa 7") embaixo. */
async function imagemPng(item: ItemQr): Promise<string> {
  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, item.link, { width: LADO, margin: 4, errorCorrectionLevel: "M" });
  const tela = document.createElement("canvas");
  tela.width = LADO;
  tela.height = LADO + 130;
  const x = tela.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, tela.width, tela.height);
  x.drawImage(qr, 0, 0);
  x.fillStyle = "#111";
  x.textAlign = "center";
  x.textBaseline = "middle";
  let tamanho = 72;
  do x.font = `bold ${tamanho--}px sans-serif`;
  while (x.measureText(item.legenda).width > LADO - 80 && tamanho > 20);
  x.fillText(item.legenda, LADO / 2, LADO + 65);
  return tela.toDataURL("image/png");
}

function baixar(href: string, nome: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
}

function Linha({ item, arquivo }: { item: ItemQr; arquivo: string }) {
  const [previa, setPrevia] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  const base = `${arquivo}-${nomeDeArquivo(item.titulo)}`;

  const tentar = async (fazer: () => Promise<void>) => {
    setErro(false);
    try {
      await fazer();
    } catch {
      setErro(true);
    }
  };

  return (
    <li>
      <div className="chaveiro">
        <b>{item.titulo}</b>
        <code>{item.link}</code>
        {erro && <span className="erro">Não deu para gerar o QR code. Tente de novo.</span>}
        {previa && <img className="qrprev" src={previa} alt={`QR code: ${item.titulo}`} />}
      </div>
      <div className="linha">
        <button type="button" className="acao" onClick={() => (previa ? setPrevia(null) : tentar(async () => setPrevia(await imagemPng(item))))}>
          {previa ? "Esconder" : "Ver"}
        </button>
        <button type="button" className="acao principal" onClick={() => tentar(async () => baixar(await imagemPng(item), `${base}.png`))}>
          Baixar PNG
        </button>
        <button
          type="button"
          className="acao"
          onClick={() =>
            tentar(async () => {
              const svg = await QRCode.toString(item.link, { type: "svg", margin: 4, errorCorrectionLevel: "M" });
              const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
              baixar(url, `${base}.svg`);
              setTimeout(() => URL.revokeObjectURL(url), 10_000);
            })
          }
        >
          Baixar SVG
        </button>
      </div>
    </li>
  );
}

/** Lista de QR codes com Ver / Baixar PNG (imprimir) / Baixar SVG (gráfica). Gera tudo no aparelho. */
export default function QrCodes({ itens, arquivo, titulo, explicacao }: { itens: ItemQr[]; arquivo: string; titulo?: string; explicacao?: string }) {
  return (
    <>
      <h2>{titulo ?? "QR codes para os clientes"}</h2>
      <div className="caixa">
        {explicacao ? <p className="suave">{explicacao}</p> : <p className="suave">
          O cliente aponta a câmera do celular e abre a página do restaurante. O QR da mesa conta como toque, mas <b>não vale carimbo</b>: o
          carimbo vem do chaveiro, com a aprovação do garçom. PNG é para imprimir; SVG é para gráfica (não perde qualidade).
        </p>}
        <ul className="lista">
          {itens.map((item) => (
            <Linha key={item.id} item={item} arquivo={arquivo} />
          ))}
        </ul>
      </div>
    </>
  );
}
