// Regras do painel sem dependências, para poderem ser testadas.
import { normalizarWhatsApp } from "./cadastro.ts";

export type Dia = { ano: number; mes: number; dia: number };

export function hojeEmSaoPaulo(agora = new Date()): Dia {
  const [ano, mes, dia] = agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).split("-").map(Number);
  return { ano, mes, dia };
}

/** Os próximos 7 dias, a partir de hoje. */
export function semana(hoje: Dia): (Dia & { daqui: number })[] {
  return Array.from({ length: 7 }, (_, daqui) => {
    const d = new Date(Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia + daqui));
    return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate(), daqui };
  });
}

type Aniversario = { aniversario_dia: number | null; aniversario_mes: number | null };

export function aniversariantes<T extends Aniversario>(clientes: T[], hoje: Dia): (T & { daqui: number })[] {
  const dias = semana(hoje);
  return clientes
    .flatMap((c) => {
      const achado = dias.find((d) => {
        if (c.aniversario_mes !== d.mes) return false;
        if (c.aniversario_dia === d.dia) return true;
        // Quem nasceu em 29/02 comemora em 28/02 nos anos comuns.
        const bissexto = new Date(Date.UTC(d.ano, 1, 29)).getUTCMonth() === 1;
        return !bissexto && d.mes === 2 && d.dia === 28 && c.aniversario_dia === 29;
      });
      return achado ? [{ ...c, daqui: achado.daqui }] : [];
    })
    .sort((a, b) => a.daqui - b.daqui);
}

/** CSV para o Excel em português (BOM e ";"). Neutraliza fórmulas vindas do nome. */
export function csv(linhas: (string | number)[][]): string {
  const celula = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + linhas.map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n";
}

export type CardapioEditado = { cat: string; itens: [string, string, string][] }[];

function lerPreco(texto: string): number | null {
  const t = texto.trim().replace(/^R\$\s*/, "");
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(t)) return null;
  return Number(t.replace(",", "."));
}

/** Valida o formulário de ajustes. O link vira href na página: só https. */
export function lerAjustes(campos: Record<string, string>) {
  const v = (k: string) => (campos[k] ?? "").trim();
  const erro = (mensagem: string) => ({ erro: mensagem }) as const;

  const nome = v("nome");
  if (nome.length < 2 || nome.length > 80) return erro("O nome precisa ter de 2 a 80 letras.");
  const slogan = v("slogan");
  if (slogan.length > 160) return erro("O slogan passa de 160 letras.");

  const instagram = v("instagram")
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "");
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return erro("Confira o usuário do Instagram.");

  const whatsapp = v("whatsapp") ? normalizarWhatsApp(v("whatsapp")) : null;
  if (v("whatsapp") && !whatsapp) return erro("Confira o WhatsApp com DDD.");

  const link = v("link_avaliacao");
  if (link && !(URL.canParse(link) && new URL(link).protocol === "https:"))
    return erro("O link de avaliação precisa começar com https://");

  const menu = v("link_cardapio");
  if (menu && !(menu.length <= 500 && URL.canParse(menu) && new URL(menu).protocol === "https:"))
    return erro("O link do cardápio precisa começar com https://");

  const meta = Number(v("meta_fidelidade"));
  if (!Number.isInteger(meta) || meta < 1 || meta > 50) return erro("A meta vai de 1 a 50 visitas.");
  const premio = v("premio");
  if (!premio || premio.length > 120) return erro("Descreva o prêmio (até 120 letras).");

  let bruto: CardapioEditado;
  try {
    bruto = JSON.parse(campos.cardapio ?? "");
    if (!Array.isArray(bruto) || bruto.length > 20) return erro("Use até 20 categorias.");
    const cardapio = [];
    for (const categoria of bruto) {
      const cat = String(categoria.cat).trim();
      if (!cat || cat.length > 40) return erro("Toda categoria precisa de um nome (até 40 letras).");
      if (categoria.itens.length > 100) return erro(`"${cat}" tem mais de 100 itens.`);
      const itens: [string, string, number][] = [];
      for (const [n, d, p] of categoria.itens) {
        const item = String(n).trim();
        const descricao = String(d).trim();
        const preco = lerPreco(String(p));
        if (!item || item.length > 80) return erro(`Há item sem nome (ou longo demais) em "${cat}".`);
        if (descricao.length > 160) return erro(`Descrição longa demais em "${item}".`);
        if (preco === null) return erro(`Confira o preço de "${item}" (ex.: 12,50).`);
        itens.push([item, descricao, preco]);
      }
      cardapio.push({ cat, itens });
    }
    return {
      dados: {
        nome,
        slogan,
        instagram: instagram || null,
        whatsapp,
        link_avaliacao: link || null,
        link_cardapio: menu ? new URL(menu).href : null,
        meta_fidelidade: meta,
        premio,
        cardapio,
      },
    } as const;
  } catch {
    return erro("Não deu para ler o cardápio.");
  }
}
