"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import Capa from "./Capa";
import { entrarNaFila } from "@/app/e/[slug]/fila/actions";
import { mascararWhatsApp } from "@/lib/cadastro";
import { liberarSom } from "@/lib/som";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

type Props = { slug: string; nome: string; logo: string | null; foto: string | null; esperando: number; aberta: boolean; exigirCodigo: boolean; maxPessoas: number };

export default function EntradaFila({ slug, nome, logo, foto, esperando, aberta, exigirCodigo, maxPessoas }: Props) {
  const [resultado, enviar, enviando] = useActionState(entrarNaFila, null);
  const [zap, setZap] = useState("");
  const [pessoas, setPessoas] = useState(2);
  const form = useRef<HTMLFormElement>(null);
  // Leva a pessoa direto ao campo que precisa de correção.
  useEffect(() => {
    if (!resultado?.campo) return;
    const nome = resultado.campo === "aniversario" ? "dia" : resultado.campo;
    form.current?.querySelector<HTMLElement>(`[name="${nome}"]:not([type=hidden])`)?.focus();
  }, [resultado]);
  const ruim = (campo: string) => (resultado?.campo === campo ? "bad" : undefined);

  return (
    <main className="gate entrada">
      <div className="gbox">
        <Capa foto={foto} logo={logo} nome={nome} />
        <h1>{nome}</h1>
        <p>{esperando === 0 ? "Ninguém na sua frente." : esperando === 1 ? "1 mesa na sua frente." : `${esperando} mesas na sua frente.`}</p>

        {!aberta ? (
          <p>A fila está fechada no momento. Fale com a recepção.</p>
        ) : (
          <form
            ref={form}
            className="frm"
            noValidate
            action={enviar}
            // Envio manual para o React não limpar os campos quando há erro.
            onSubmit={(ev) => {
              ev.preventDefault();
              liberarSom(); // este toque libera o alerta da página ao vivo
              const dados = new FormData(ev.currentTarget);
              startTransition(() => enviar(dados));
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="fNome">Seu nome</label>
            <input id="fNome" name="nome" className={ruim("nome")} autoComplete="name" maxLength={80} />
            <label htmlFor="fZap">WhatsApp</label>
            <input
              id="fZap"
              name="whatsapp"
              className={ruim("whatsapp")}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="(11) 99999-9999"
              value={zap}
              onChange={(ev) => setZap(mascararWhatsApp(ev.target.value))}
            />
            <label htmlFor="fDia">Data de nascimento</label>
            <div className="bday">
              <select id="fDia" name="dia" className={ruim("aniversario")} aria-label="Dia" defaultValue="">
                <option value="">Dia</option>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
              <select name="mes" className={ruim("aniversario")} aria-label="Mês" defaultValue="">
                <option value="">Mês</option>
                {MESES.map((mes, i) => (
                  <option key={mes} value={i + 1}>
                    {mes}
                  </option>
                ))}
              </select>
            </div>
            <label htmlFor="fPessoas">Quantas pessoas?</label>
            <div className="contador">
              <button type="button" aria-label="Menos uma pessoa" disabled={pessoas <= 1} onClick={() => setPessoas(pessoas - 1)}>
                −
              </button>
              <output id="fPessoas" aria-live="polite">
                {pessoas}
              </output>
              <button type="button" aria-label="Mais uma pessoa" disabled={pessoas >= maxPessoas} onClick={() => setPessoas(pessoas + 1)}>
                +
              </button>
              <input type="hidden" name="pessoas" value={pessoas} />
            </div>
            {exigirCodigo && (
              <>
                <label htmlFor="fCodigo">Código do dia (está na recepção)</label>
                <input id="fCodigo" name="codigo" className={ruim("codigo")} inputMode="numeric" autoComplete="off" maxLength={4} />
              </>
            )}
            <label className="chk">
              <input type="checkbox" name="promocoes" defaultChecked />
              <span>Quero receber promoções deste restaurante</span>
            </label>
            <p className="err" role="alert">
              {resultado?.erro}
            </p>
            <button className="gbtn" type="submit" disabled={enviando}>
              {enviando ? "Entrando…" : "Entrar na fila"}
            </button>
          </form>
        )}
        <p className="note">
          Seus dados são usados para organizar a fila. Veja a <Link href={`/e/${slug}/privacidade`}>política de privacidade</Link>.
        </p>
      </div>
    </main>
  );
}
