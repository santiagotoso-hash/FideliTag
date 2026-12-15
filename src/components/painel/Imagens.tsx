"use client";

import { useState, useTransition } from "react";
import { enviarImagem, removerImagem, type Retorno } from "@/app/painel/actions";
import type { TipoImagem } from "@/lib/imagem";
import { reduzir } from "@/lib/reduzir";

const CAMPOS = [
  { tipo: "logo", titulo: "Logomarca", ajuda: "Aparece acima do nome.", lado: 600, formato: "image/png" },
  { tipo: "foto", titulo: "Foto", ajuda: "Substitui o desenho do topo. Fica melhor deitada.", lado: 1600, formato: "image/jpeg" },
] as const;

export default function Imagens({ logo, foto }: { logo: string | null; foto: string | null }) {
  const atual: Record<TipoImagem, string | null> = { logo, foto };
  const [retorno, setRetorno] = useState<Retorno>(null);
  const [ocupado, iniciar] = useTransition();

  return (
    <>
      <h2>Imagens da página</h2>
      <div className="caixa campos">
        {CAMPOS.map(({ tipo, titulo, ajuda, lado, formato }) => (
          <div key={tipo} className="imagem">
            <b>{titulo}</b>
            <span className="suave">{ajuda}</span>
            {atual[tipo] && <img src={atual[tipo]} alt={`${titulo} atual`} />}
            <div className="linha">
              <label className="acao">
                {atual[tipo] ? "Trocar" : "Enviar"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label={`Enviar ${titulo.toLowerCase()}`}
                  className="escondido"
                  disabled={ocupado}
                  onChange={(ev) => {
                    const arquivo = ev.target.files?.[0];
                    ev.target.value = ""; // permite escolher o mesmo arquivo de novo
                    if (!arquivo) return;
                    iniciar(async () => {
                      setRetorno(null);
                      try {
                        const dados = new FormData();
                        dados.set("tipo", tipo);
                        dados.set("arquivo", await reduzir(arquivo, lado, formato));
                        setRetorno(await enviarImagem(dados));
                      } catch {
                        setRetorno({ erro: "Não deu para ler essa imagem. Use JPG ou PNG." });
                      }
                    });
                  }}
                />
              </label>
              {atual[tipo] && (
                <button type="button" className="acao" disabled={ocupado} onClick={() => iniciar(async () => setRetorno(await removerImagem(tipo)))}>
                  Remover
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className={retorno?.erro ? "erro" : "certo"} role="status">
        {ocupado ? "Enviando…" : (retorno?.erro ?? retorno?.ok)}
      </p>
    </>
  );
}
