"use client";

import { startTransition, useActionState, useState } from "react";
import type { Retorno } from "@/app/painel/actions";
import { MODELOS_PADRAO } from "@/lib/whatsapp";
import type { EstadoWhatsapp } from "@/lib/whatsapp-envios";
import CampoSenha from "./CampoSenha";

type Acao = (anterior: Retorno, form: FormData) => Promise<Retorno>;
type Props = { estado: EstadoWhatsapp | null; salvar: Acao; testar: Acao; id?: string };

const VAZIO: EstadoWhatsapp = {
  provedor: "zapi",
  ativo: false,
  enviaPromocoes: true,
  enviaAniversario: false,
  enviaPremio: false,
  msgAniversario: "",
  msgPremio: "",
  zapi: { instanceId: "", temToken: false, temClientToken: false },
  meta: { phoneNumberId: "", temToken: false, idioma: "pt_BR", modelos: { promocao: "", aniversario: "", premio: "" } },
};

/** Envio de mensagens por API de WhatsApp. A chave é guardada cifrada e nunca volta para esta tela. */
export default function ConfigWhatsapp({ estado, salvar, testar, id }: Props) {
  const e = estado ?? VAZIO;
  const [provedor, setProvedor] = useState(e.provedor);
  const [retorno, enviar, enviando] = useActionState(salvar, null);
  const [retornoTeste, enviarTeste, testando] = useActionState(testar, null);

  return (
    <>
      <h2>WhatsApp automático</h2>
      <p className="suave">
        O restaurante contrata o serviço de WhatsApp por conta própria e informa aqui a chave. Com ele ligado, o sistema envia sozinho as promoções,
        os parabéns de aniversário e o aviso de cartela completa. A chave fica guardada cifrada e não aparece de novo nesta tela.
      </p>
      <form
        className="caixa campos whats"
        onSubmit={(ev) => {
          ev.preventDefault();
          const dados = new FormData(ev.currentTarget);
          startTransition(() => enviar(dados));
        }}
      >
        {id && <input type="hidden" name="id" value={id} />}

        <div className="duplo">
          <label className="marcar">
            <input type="radio" name="provedor" value="zapi" checked={provedor === "zapi"} onChange={() => setProvedor("zapi")} />
            <span>
              <b>Z-API</b>
              <br />
              <span className="suave">
                Simples e barato: o restaurante conecta o próprio WhatsApp por QR code. <b>Risco:</b> não é oficial; se disparar muita mensagem em
                pouco tempo, o WhatsApp pode banir o número.
              </span>
            </span>
          </label>
          <label className="marcar">
            <input type="radio" name="provedor" value="meta" checked={provedor === "meta"} onChange={() => setProvedor("meta")} />
            <span>
              <b>API oficial da Meta</b>
              <br />
              <span className="suave">
                Sem risco de banimento, mas exige conta Business verificada e <b>modelos de mensagem aprovados pela Meta</b>, e cada conversa iniciada
                pelo restaurante é cobrada pela Meta.
              </span>
            </span>
          </label>
        </div>

        {provedor === "zapi" ? (
          <>
            <label>
              ID da instância
              <input name="zapi_instancia" defaultValue={e.zapi.instanceId} autoComplete="off" />
            </label>
            <label>
              Token da instância
              <CampoSenha name="zapi_token" autoComplete="off" placeholder={e.zapi.temToken ? "•••••• já guardado (deixe em branco para manter)" : ""} />
            </label>
            <label>
              Client-Token (segurança da conta, se estiver ativado na Z-API)
              <CampoSenha name="zapi_client_token" autoComplete="off" placeholder={e.zapi.temClientToken ? "•••••• já guardado (deixe em branco para manter)" : "opcional"} />
            </label>
          </>
        ) : (
          <>
            <label>
              ID do número de telefone (Phone number ID)
              <input name="meta_numero_id" inputMode="numeric" defaultValue={e.meta.phoneNumberId} autoComplete="off" />
            </label>
            <label>
              Token de acesso permanente
              <CampoSenha name="meta_token" autoComplete="off" placeholder={e.meta.temToken ? "•••••• já guardado (deixe em branco para manter)" : ""} />
            </label>
            <label>
              Idioma dos modelos
              <input name="meta_idioma" className="curto" defaultValue={e.meta.idioma} autoComplete="off" />
            </label>
            <label>
              Modelo da promoção
              <input name="meta_modelo_promocao" defaultValue={e.meta.modelos.promocao} placeholder="nome_do_modelo" autoComplete="off" />
              <span className="suave">Variáveis do corpo: {"{{1}}"} nome, {"{{2}}"} mensagem, {"{{3}}"} link.</span>
            </label>
            <label>
              Modelo do aniversário
              <input name="meta_modelo_aniversario" defaultValue={e.meta.modelos.aniversario} placeholder="nome_do_modelo" autoComplete="off" />
              <span className="suave">Variáveis: {"{{1}}"} nome, {"{{2}}"} restaurante.</span>
            </label>
            <label>
              Modelo do prêmio
              <input name="meta_modelo_premio" defaultValue={e.meta.modelos.premio} placeholder="nome_do_modelo" autoComplete="off" />
              <span className="suave">Variáveis: {"{{1}}"} nome, {"{{2}}"} restaurante, {"{{3}}"} código, {"{{4}}"} prêmio.</span>
            </label>
          </>
        )}

        <h3>O que enviar</h3>
        <label className="marcar">
          <input type="checkbox" name="ativo" value="1" defaultChecked={e.ativo} />
          <span>
            <b>Envio ligado</b> <span className="suave">(desmarque para pausar tudo sem apagar a chave)</span>
          </span>
        </label>
        <label className="marcar">
          <input type="checkbox" name="envia_promocoes" value="1" defaultChecked={e.enviaPromocoes} />
          <span>Promoções: botão “Enviar pelo WhatsApp automático” em Clientes (só para quem aceitou receber)</span>
        </label>
        <label className="marcar">
          <input type="checkbox" name="envia_aniversario" value="1" defaultChecked={e.enviaAniversario} />
          <span>Aniversário: parabéns automático, uma vez por ano (só para quem aceitou promoções)</span>
        </label>
        <label className="marcar">
          <input type="checkbox" name="envia_premio" value="1" defaultChecked={e.enviaPremio} />
          <span>Cartela completa: avisa o cliente do prêmio e do código quando ele completa os carimbos</span>
        </label>

        {provedor === "zapi" && (
          <>
            <label>
              Texto do aniversário (opcional)
              <textarea name="msg_aniversario" rows={3} maxLength={1000} defaultValue={e.msgAniversario} placeholder={MODELOS_PADRAO.aniversario} />
              <span className="suave">Pode usar {"{nome}"} e {"{restaurante}"}.</span>
            </label>
            <label>
              Texto do prêmio (opcional)
              <textarea name="msg_premio" rows={3} maxLength={1000} defaultValue={e.msgPremio} placeholder={MODELOS_PADRAO.premio} />
              <span className="suave">Pode usar {"{nome}"}, {"{restaurante}"}, {"{premio}"} e {"{codigo}"}.</span>
            </label>
          </>
        )}

        <div className="linha">
          <button className="acao principal" disabled={enviando}>
            {enviando ? "Salvando…" : "Salvar"}
          </button>
          <span className={retorno?.erro ? "erro" : "certo"} role="status">
            {!enviando && (retorno?.erro ?? retorno?.ok)}
          </span>
        </div>
      </form>

      {estado && (
        <form
          className="caixa linha"
          onSubmit={(ev) => {
            ev.preventDefault();
            const dados = new FormData(ev.currentTarget);
            startTransition(() => enviarTeste(dados));
          }}
        >
          {id && <input type="hidden" name="id" value={id} />}
          <input className="medio" name="telefone" inputMode="tel" placeholder="WhatsApp para o teste: 71 99999-0000" aria-label="WhatsApp para o teste" />
          <button className="acao" disabled={testando}>
            {testando ? "Enviando…" : "Enviar mensagem de teste"}
          </button>
          <span className={retornoTeste?.erro ? "erro" : "certo"} role="status">
            {!testando && (retornoTeste?.erro ?? retornoTeste?.ok)}
          </span>
        </form>
      )}
    </>
  );
}
