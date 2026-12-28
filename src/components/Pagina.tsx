"use client";

import { useState, useTransition } from "react";
import { sair } from "@/app/e/[slug]/actions";
import { ZAP_LITOCODE } from "@/lib/litocode";
import type { Cliente, Estabelecimento, Local } from "@/lib/tipos";
import Cadastro from "./Cadastro";
import Cardapio from "./Cardapio";
import Cena from "./Cena";
import Fidelidade from "./Fidelidade";
import Folha from "./Folha";
import SemNfc from "./SemNfc";

type Props = {
  estabelecimento: Omit<Estabelecimento, "id">;
  cliente: Cliente | null;
  local: Local;
  chaveiro: string | null;
  logo: string | null;
  foto: string | null;
};

export default function Pagina({ estabelecimento: e, cliente, local, chaveiro, logo, foto }: Props) {
  const [portaAberta, setPortaAberta] = useState(true);
  const [folha, setFolha] = useState<"cardapio" | "fidelidade" | null>(null);
  const [saindo, iniciarSaida] = useTransition();

  const rotulo = local?.tipo === "mesa" ? `Mesa ${local.numero}` : local?.tipo === "balcao" ? "Balcão" : null;
  const onde = local?.tipo === "mesa" ? `na mesa ${local.numero} do` : local?.tipo === "balcao" ? "no balcão do" : "no";
  const mensagem = `Olá! Estou ${onde} ${e.nome}.`;
  const fechar = () => setFolha(null);
  const iconeCardapio = (
    <>
      <span className="ic" style={{ background: "#1a1414" }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
      </span>
      <span>
        <b>Cardápio</b>
        <small>Petiscos, pratos e bebidas</small>
      </span>
      <span className="go">›</span>
    </>
  );

  return (
    <div className="wrap">
      {foto ? (
        <header className="hero capa">
          <img className="fundo" src={foto} alt="" />
          <h1 className="so-leitor">{e.nome}</h1>
          {rotulo && <span className="mesa">{rotulo}</span>}
          {logo && <img className="logo" src={logo} alt={e.nome} />}
        </header>
      ) : (
        <header className="hero">
          <div className="top">
            <span />
            {rotulo && <span className="mesa">{rotulo}</span>}
          </div>
          {logo && <img className="logo" src={logo} alt="" />}
          <h1>{e.nome}</h1>
          <p>{e.slogan}</p>
          <Cena />
        </header>
      )}

      {cliente && (
        <div className="user">
          <span className="av">{cliente.nome[0].toUpperCase()}</span>
          <span>
            Olá, <b>{cliente.nome.split(" ")[0]}</b>
          </span>
          <button
            disabled={saindo}
            onClick={() =>
              iniciarSaida(async () => {
                await sair(e.slug);
                setPortaAberta(true);
              })
            }
          >
            Sair
          </button>
        </div>
      )}

      <nav className="acts" aria-label="Ações">
        {e.link_cardapio ? (
          <a className="btn main" href={e.link_cardapio} target="_blank" rel="noopener">
            {iconeCardapio}
          </a>
        ) : (
          <button className="btn main" onClick={() => setFolha("cardapio")}>
            {iconeCardapio}
          </button>
        )}

        <button className="btn" onClick={() => (cliente ? setFolha("fidelidade") : setPortaAberta(true))}>
          <span className="ic" style={{ background: "var(--red)" }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="6" width="18" height="13" rx="2" />
              <circle cx="8" cy="12.5" r="1.6" />
              <circle cx="12" cy="12.5" r="1.6" />
              <circle cx="16" cy="12.5" r="1.6" />
            </svg>
          </span>
          <span>
            <b>Fidelidade</b>
            <small>
              {cliente ? `${Math.min(cliente.carimbos, e.meta_fidelidade)} de ${e.meta_fidelidade} carimbos` : "Faça seu cadastro para participar"}
            </small>
          </span>
          <span className="go">›</span>
        </button>

        {e.link_avaliacao && (
          <a className="btn" href={e.link_avaliacao} target="_blank" rel="noopener">
            <span className="ic" style={{ background: "#1f7ae0" }}>
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
              </svg>
            </span>
            <span>
              <b>Avalie a gente no Google</b>
              <small>Leva 30 segundos</small>
            </span>
            <span className="go">›</span>
          </a>
        )}

        {e.whatsapp && (
          <a className="btn" href={`https://wa.me/${e.whatsapp}?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener">
            <span className="ic" style={{ background: "#1fa855" }}>
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2c.1.2.1.4 0 .6l-.4.6c-.2.2-.3.4-.1.7.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.7-.1l.9-1.1c.2-.3.4-.2.7-.1l2 .9c.3.1.5.2.5.4.1.1.1.7-.1 1.3z" />
              </svg>
            </span>
            <span>
              <b>Chamar no WhatsApp</b>
              {local?.tipo === "mesa" && <small>Mensagem já sai com a mesa {local.numero}</small>}
            </span>
            <span className="go">›</span>
          </a>
        )}

        {e.instagram && (
          <a className="btn" href={`https://instagram.com/${e.instagram}`} target="_blank" rel="noopener">
            <span className="ic" style={{ background: "linear-gradient(135deg,#f9a63a,#e1306c 55%,#833ab4)" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
              </svg>
            </span>
            <span>
              <b>Siga no Instagram</b>
              <small>@{e.instagram}</small>
            </span>
            <span className="go">›</span>
          </a>
        )}
      </nav>

      <footer className="foot">
        <span>
          <img src="/litocode.png" alt="" width={28} height={28} />
          Um sistema da <b>LitoCode</b>
        </span>
        <a href={ZAP_LITOCODE} target="_blank" rel="noopener">
          Falar com a LitoCode no WhatsApp
        </a>
      </footer>

      {!cliente && portaAberta && (
        <Cadastro
          slug={e.slug}
          nome={e.nome}
          meta={e.meta_fidelidade}
          rotulo={rotulo}
          chaveiro={chaveiro}
          logo={logo}
          foto={foto}
          aoPular={() => setPortaAberta(false)}
        />
      )}

      {folha === "cardapio" && (
        <Folha titulo="Cardápio" aoFechar={fechar} metade>
          <Cardapio categorias={e.cardapio} />
        </Folha>
      )}
      {folha === "fidelidade" && cliente && (
        <Folha titulo="Cartão fidelidade" aoFechar={fechar}>
          <Fidelidade carimbos={cliente.carimbos} meta={e.meta_fidelidade} premio={e.premio} codigo={cliente.codigoPremio} />
          {cliente.carimbos < e.meta_fidelidade && (
            <>
              <p className="note">Depois de pagar a conta, peça o chaveiro ao garçom e encoste o celular. Vale um carimbo por dia.</p>
              <SemNfc slug={e.slug} />
            </>
          )}
        </Folha>
      )}
    </div>
  );
}
