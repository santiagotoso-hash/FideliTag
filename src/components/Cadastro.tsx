"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { cadastrar } from "@/app/e/[slug]/actions";
import { mascararWhatsApp } from "@/lib/cadastro";
import Capa from "./fila/Capa";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

type Props = { slug: string; nome: string; meta: number; rotulo: string | null; chaveiro: string | null; logo: string | null; foto: string | null; aoPular: () => void };

export default function Cadastro({ slug, nome, meta, rotulo, chaveiro, logo, foto, aoPular }: Props) {
  const [resultado, enviar, enviando] = useActionState(cadastrar, null);
  const [zap, setZap] = useState("");
  const form = useRef<HTMLFormElement>(null);
  // Leva a pessoa direto ao campo que precisa de correção.
  useEffect(() => {
    if (!resultado?.campo) return;
    const campo = resultado.campo === "aniversario" ? "dia" : resultado.campo;
    form.current?.querySelector<HTMLElement>(`[name="${campo}"]`)?.focus();
  }, [resultado]);
  const ruim = (campo: string) => (resultado?.campo === campo ? "bad" : undefined);

  return (
    <div className="gate entrada cadastro" role="dialog" aria-modal="true" aria-labelledby="gNome">
      <div className="gbox">
        {rotulo && (
          <div>
            <span className="mesa">{rotulo}</span>
          </div>
        )}
        <Capa foto={foto} logo={logo} nome={nome} />
        <h1 id="gNome">{nome}</h1>
        <p>{chaveiro ? "Faça seu cadastro para pedir o carimbo desta visita." : "Faça seu cadastro uma vez e ganhe benefícios na casa."}</p>
        <ul className="perks">
          <li>Carimbo no cartão fidelidade a cada visita</li>
          <li>Prêmio na {meta}ª visita</li>
          <li>Mimo no seu aniversário</li>
        </ul>
        <form
          ref={form}
          className="frm"
          noValidate
          action={enviar}
          // Envio manual para o React não limpar os campos quando há erro.
          onSubmit={(ev) => {
            ev.preventDefault();
            const dados = new FormData(ev.currentTarget);
            startTransition(() => enviar(dados));
          }}
        >
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="chaveiro" value={chaveiro ?? ""} />
          <label htmlFor="fNome">Seu nome</label>
          <input id="fNome" name="nome" className={ruim("nome")} autoComplete="name" maxLength={80} placeholder="Como você gosta de ser chamado" />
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
          <label htmlFor="fDia">Aniversário</label>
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
          <label className="chk">
            <input type="checkbox" name="promocoes" defaultChecked />
            <span>
              Aceito receber promoções e novidades do <b>{nome}</b> pelo WhatsApp. Posso cancelar quando quiser.
            </span>
          </label>
          <p className="err" role="alert">
            {resultado?.erro}
          </p>
          <button className="gbtn" type="submit" disabled={enviando}>
            {enviando ? "Salvando…" : "Entrar e ganhar carimbos"}
          </button>
          {resultado?.duplicado && !enviando && (
            <button
              type="button"
              className="gsec"
              onClick={(ev) => {
                const dados = new FormData(ev.currentTarget.form!);
                dados.set("confirmado", "1");
                startTransition(() => enviar(dados));
              }}
            >
              Cadastrar mesmo assim
            </button>
          )}
        </form>
        <button className="skip" onClick={aoPular}>
          Só ver o cardápio
        </button>
        <p className="note">
          Seus dados ficam só com o bar, para a fidelidade e, se você autorizar, para promoções. Veja a{" "}
          <Link href={`/e/${slug}/privacidade`}>política de privacidade</Link>.
        </p>
      </div>
    </div>
  );
}
