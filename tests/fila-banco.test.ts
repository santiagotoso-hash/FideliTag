// Regras da fila no banco. Precisa do Supabase local ligado (npm run db:start); nunca roda contra a nuvem.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: chave } = process.env;
const local = !!url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const ligado = local && !!chave && (await fetch(`${url}/rest/v1/`, { headers: { apikey: chave } }).then((r) => r.ok, () => false));

describe("fila no banco", { skip: ligado ? false : "banco local desligado" }, () => {
  let banco: SupabaseClient;
  const bares: string[] = [];

  async function rpc<T = string>(funcao: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await banco.rpc(funcao, args);
    if (error) throw new Error(`${funcao}: ${error.message}`);
    return data as T;
  }

  async function criarBar({ modulo = true, aberta = true } = {}) {
    const bar = await banco.from("estabelecimentos").insert({ slug: `teste-fila-${randomBytes(6).toString("hex")}`, nome: "Teste" }).select("id").single();
    if (bar.error) throw bar.error;
    bares.push(bar.data.id);
    const config = await banco.from("fila_config").insert({ estabelecimento_id: bar.data.id, modulo_ativo: modulo, aberta });
    if (config.error) throw config.error;
    return bar.data.id as string;
  }

  let numero = 0;
  async function entrar(bar: string, nome: string, extra: Record<string, unknown> = {}, confirmar = true) {
    const token = randomBytes(32).toString("base64url");
    const [r] = await rpc<{ situacao: string; entrada_id: string }[]>("fila_entrar", {
      p_estab: bar, p_nome: nome, p_whatsapp: `55119${String(++numero).padStart(8, "0")}`, p_pessoas: 2, p_token: token, p_origem: "qr", ...extra,
    });
    // A maior parte dos testes parte do grupo já confirmado pela recepção.
    if (confirmar && r.entrada_id) await acao(bar, r.entrada_id, "confirmar");
    return { token, id: r.entrada_id, situacao: r.situacao };
  }

  const acao = (bar: string, id: string, p_acao: string, p_agora?: string) =>
    rpc("fila_acao", { p_estab: bar, p_entrada: id, p_acao, p_por: "dono", ...(p_agora && { p_agora }) });

  type Grupo = { id: string; nome: string; status: string; ausencias: number; prazo_em: string | null; visto_em: string | null };
  const painel = async (bar: string) => (await rpc<{ grupos: Grupo[] }>("fila_painel", { p_estab: bar })).grupos;
  const aguardando = async (bar: string) => (await painel(bar)).filter((g) => g.status === "aguardando").map((g) => g.nome);
  const estado = (token: string) => rpc<Record<string, any> | null>("fila_estado", { p_token: token });
  const daqui = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

  before(() => {
    banco = createClient(url!, chave!, { auth: { persistSession: false } });
  });
  after(async () => {
    if (bares.length) await banco.from("estabelecimentos").delete().in("id", bares);
  });

  test("módulo desligado recusa tudo", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    await banco.from("fila_config").update({ modulo_ativo: false }).eq("estabelecimento_id", bar);
    assert.equal((await entrar(bar, "Bia")).situacao, "desligado");
    assert.equal(await acao(bar, a.id, "chamar"), "desligado");
    assert.equal(await rpc("fila_abrir", { p_estab: bar, p_aberta: true }), "desligado");
    assert.equal(await rpc("fila_cliente", { p_token: a.token, p_acao: "desistir" }), "desligado");
    assert.equal(await estado(a.token), null);
    assert.equal(await rpc("fila_painel", { p_estab: bar }), null);
  });

  test("fila fechada não aceita entrada nova, mas quem está continua", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    await rpc("fila_abrir", { p_estab: bar, p_aberta: false });
    assert.equal((await entrar(bar, "Bia")).situacao, "fechada");
    assert.equal((await estado(a.token))?.posicao, 1);
  });

  test("cliente da fidelidade não é duplicado e o mesmo número não entra duas vezes", async () => {
    const bar = await criarBar();
    await banco.from("clientes").insert({ estabelecimento_id: bar, nome: "Nome Antigo", whatsapp: "5511988887777" });
    const zap = { p_whatsapp: "5511988887777", p_aceita: true };
    assert.equal((await entrar(bar, "Apelido", zap)).situacao, "ok");
    assert.equal((await entrar(bar, "Outra", zap)).situacao, "ja_na_fila");
    const { data } = await banco.from("clientes").select("nome, aceita_promocoes, consentimento_em, aparelhos(id)").eq("estabelecimento_id", bar);
    assert.equal(data?.length, 1);
    assert.equal(data![0].nome, "Nome Antigo");
    assert.equal(data![0].aceita_promocoes, true);
    assert.ok(data![0].consentimento_em);
    assert.equal((data![0].aparelhos as unknown[]).length, 0);
  });

  test("A, B, C: A não vem e a ordem passa a B, A, C", async () => {
    const bar = await criarBar();
    const [a] = [await entrar(bar, "Ana"), await entrar(bar, "Bia"), await entrar(bar, "Caio")];
    await acao(bar, a.id, "chamar");
    assert.equal(await acao(bar, a.id, "nao_veio"), "ok");
    assert.deepEqual(await aguardando(bar), ["Bia", "Ana", "Caio"]);
    const s = await estado(a.token);
    assert.equal(s?.posicao, 2);
    assert.equal(s?.ausencias, 1);
  });

  test("chamado fora da ordem cai uma posição, não sobe", async () => {
    const bar = await criarBar();
    const grupos = [];
    for (const nome of ["Ana", "Bia", "Caio", "Duda", "Edu"]) grupos.push(await entrar(bar, nome));
    await acao(bar, grupos[3].id, "chamar");
    await acao(bar, grupos[3].id, "nao_veio");
    assert.deepEqual(await aguardando(bar), ["Ana", "Bia", "Caio", "Edu", "Duda"]);
  });

  test("sozinho na fila continua em primeiro; ausências não removem", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    for (let i = 0; i < 2; i++) {
      await acao(bar, a.id, "chamar");
      await acao(bar, a.id, "nao_veio");
    }
    const [g] = await painel(bar);
    assert.deepEqual([g.status, g.ausencias], ["aguardando", 2]);
    assert.equal((await estado(a.token))?.posicao, 1);
  });

  test("prazo vencido não muda nada; +3 min só uma vez", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    await acao(bar, a.id, "chamar");
    const [antes] = await painel(bar);
    assert.equal((await estado(a.token))?.status, "chamado");
    assert.equal((await rpc<{ grupos: Grupo[] }>("fila_painel", { p_estab: bar, p_agora: daqui(60) })).grupos[0].status, "chamado");
    assert.equal(await acao(bar, a.id, "mais_tempo"), "ok");
    assert.equal(await acao(bar, a.id, "mais_tempo"), "ja_usado");
    const [depois] = await painel(bar);
    assert.equal(Date.parse(depois.prazo_em!) - Date.parse(antes.prazo_em!), 3 * 60_000);
  });

  test("dois funcionários chamam ao mesmo tempo: uma chamada só", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    const r = await Promise.all([acao(bar, a.id, "chamar"), acao(bar, a.id, "chamar")]);
    assert.deepEqual(r.sort(), ["mudou", "ok"]);
    const { data } = await banco.from("fila_chamadas").select("id").eq("entrada_id", a.id);
    assert.equal(data?.length, 1);
  });

  test("entradas simultâneas não repetem a ordem", async () => {
    const bar = await criarBar();
    await Promise.all(["Ana", "Bia", "Caio", "Duda"].map((n) => entrar(bar, n)));
    const { data } = await banco.from("fila_entradas").select("ordem").eq("estabelecimento_id", bar);
    assert.equal(new Set(data!.map((e) => e.ordem)).size, 4);
  });

  test("visto e estou indo; desistir encerra", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    assert.equal(await rpc("fila_cliente", { p_token: a.token, p_acao: "visto" }), "mudou");
    await acao(bar, a.id, "chamar");
    assert.equal((await painel(bar))[0].visto_em, null);
    await rpc("fila_cliente", { p_token: a.token, p_acao: "vindo" });
    assert.equal((await estado(a.token))?.chamada.vindo, true);
    assert.ok((await painel(bar))[0].visto_em);
    assert.equal(await rpc("fila_cliente", { p_token: a.token, p_acao: "desistir" }), "ok");
    assert.equal(await acao(bar, a.id, "chegou"), "mudou");
    assert.equal(await acao(bar, a.id, "desfazer"), "tarde");
  });

  test("desfazer Chegou, Não veio e Remover, só por alguns segundos", async () => {
    const bar = await criarBar();
    const [a] = [await entrar(bar, "Ana"), await entrar(bar, "Bia")];
    await acao(bar, a.id, "chamar");
    for (const fim of ["chegou", "nao_veio", "remover"]) {
      await acao(bar, a.id, fim);
      assert.equal(await acao(bar, a.id, "desfazer"), "ok", fim);
      const g = (await painel(bar)).find((x) => x.id === a.id)!;
      assert.deepEqual([g.status, g.ausencias], ["chamado", 0], fim);
      assert.ok(g.prazo_em, fim);
    }
    await acao(bar, a.id, "chegou");
    assert.equal(await acao(bar, a.id, "desfazer", daqui(1)), "tarde");
  });

  test("número repetido não altera o consentimento", async () => {
    const bar = await criarBar();
    const zap = { p_whatsapp: "5511977776666" };
    await entrar(bar, "Ana", zap);
    assert.equal((await entrar(bar, "Outra", { ...zap, p_aceita: true })).situacao, "ja_na_fila");
    const { data } = await banco.from("clientes").select("aceita_promocoes, consentimento_em").eq("estabelecimento_id", bar).single();
    assert.deepEqual(data, { aceita_promocoes: false, consentimento_em: null });
  });

  test("a chave pública não lê as tabelas nem chama as funções", async () => {
    const publico = createClient(url!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    for (const tabela of ["fila_config", "fila_entradas", "fila_chamadas", "fila_avisos"]) {
      assert.ok((await publico.from(tabela).select("*").limit(1)).error, tabela);
    }
    const bar = await criarBar();
    assert.ok((await publico.rpc("fila_painel", { p_estab: bar })).error);
    assert.ok((await publico.rpc("fila_abrir", { p_estab: bar, p_aberta: false })).error);
  });

  test("pelo QR só entra na fila depois da confirmação, na ordem da inscrição", async () => {
    const bar = await criarBar();
    const zap = { p_whatsapp: "5511966665555", p_dia: 7, p_mes: 9 };
    const a = await entrar(bar, "Ana", zap, false);
    await entrar(bar, "Bia");
    assert.equal((await estado(a.token))?.status, "pendente");
    assert.equal((await estado(a.token))?.posicao, null);
    assert.deepEqual(await aguardando(bar), ["Bia"]);
    assert.equal(await acao(bar, a.id, "chamar"), "mudou");
    assert.equal((await entrar(bar, "Outra", zap)).situacao, "ja_na_fila");
    assert.equal(await acao(bar, a.id, "confirmar"), "ok");
    assert.deepEqual(await aguardando(bar), ["Ana", "Bia"]);
    const { data } = await banco.from("clientes").select("aniversario_dia, aniversario_mes").eq("estabelecimento_id", bar).eq("whatsapp", zap.p_whatsapp).single();
    assert.deepEqual(data, { aniversario_dia: 7, aniversario_mes: 9 });
  });

  test("fila primeiro e fidelidade depois: continua um cadastro só", async () => {
    const bar = await criarBar();
    await entrar(bar, "Zé", { p_whatsapp: "5511955554444", p_dia: 7, p_mes: 9 });
    await rpc("cadastrar_cliente", {
      p_estabelecimento_id: bar, p_nome: "José", p_whatsapp: "5511955554444", p_dia: 7, p_mes: 9,
      p_aceita: false, p_token_hash: randomBytes(32).toString("hex"), p_toque_id: null,
    });
    const { data } = await banco.from("clientes").select("nome").eq("estabelecimento_id", bar);
    assert.deepEqual(data, [{ nome: "Zé" }]);
  });

  test("recusar tira o pedido e dá para desfazer", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana", {}, false);
    assert.equal(await acao(bar, a.id, "remover"), "ok");
    assert.equal((await estado(a.token))?.status, "removido");
    assert.equal(await acao(bar, a.id, "desfazer"), "ok");
    assert.equal((await estado(a.token))?.status, "pendente");
  });

  test("um restaurante não mexe na fila de outro", async () => {
    const [um, outro] = [await criarBar(), await criarBar()];
    const a = await entrar(um, "Ana");
    assert.equal(await acao(outro, a.id, "chamar"), "nao_encontrado");
    assert.deepEqual(await painel(outro), []);
  });

  test("código do dia e tamanho máximo do grupo", async () => {
    const bar = await criarBar();
    await banco.from("fila_config").update({ exigir_codigo: true, max_pessoas: 6 }).eq("estabelecimento_id", bar);
    const codigo = await rpc("fila_codigo_do_dia", { p_estab: bar });
    assert.match(codigo, /^\d{4}$/);
    assert.equal((await entrar(bar, "Ana")).situacao, "codigo");
    assert.equal((await entrar(bar, "Ana", { p_codigo: codigo })).situacao, "ok");
    assert.equal((await entrar(bar, "Bia", { p_codigo: codigo, p_pessoas: 7 })).situacao, "invalido");
  });

  test("sentar vindo da fila conta como visita, e só o dono do restaurante vê", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    await acao(bar, a.id, "chamar");
    // 02:00 UTC ainda é o dia anterior em Brasília.
    await acao(bar, a.id, "chegou", "2026-03-10T02:00:00Z");

    const comoDono = async (doBar: string) => {
      const email = `dono-${randomBytes(6).toString("hex")}@teste.local`;
      const password = randomBytes(12).toString("base64url");
      const novo = await banco.auth.admin.createUser({ email, password, email_confirm: true });
      if (novo.error) throw novo.error;
      try {
        const vinculo = await banco.from("donos").insert({ user_id: novo.data.user.id, estabelecimento_id: doBar });
        if (vinculo.error) throw vinculo.error;
        const cliente = createClient(url!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
        const login = await cliente.auth.signInWithPassword({ email, password });
        if (login.error) throw login.error;
        const linhas = await cliente.from("painel_clientes").select("visitas, datas_visitas");
        if (linhas.error) throw linhas.error;
        const segredo = await cliente.from("fila_entradas").select("token");
        assert.ok(segredo.error, "o dono não lê o token do link");
        return linhas.data;
      } finally {
        await banco.auth.admin.deleteUser(novo.data.user.id);
      }
    };

    assert.deepEqual(await comoDono(bar), [{ visitas: 1, datas_visitas: ["2026-03-09"] }]);
    assert.deepEqual(await comoDono(await criarBar()), []);
  });

  test("o cliente muda a quantidade de pessoas sem perder o lugar, até ser chamado", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    await entrar(bar, "Bia");
    const mudar = (p_pessoas: number) => rpc("fila_pessoas", { p_token: a.token, p_pessoas });
    assert.equal(await mudar(5), "ok");
    assert.deepEqual([(await estado(a.token))?.pessoas, (await estado(a.token))?.posicao], [5, 1]);
    assert.equal(await mudar(0), "invalido");
    assert.equal(await mudar(21), "invalido");
    await acao(bar, a.id, "chamar");
    assert.equal(await mudar(2), "mudou");
    assert.equal((await estado(a.token))?.pessoas, 5);
  });

  test("descer troca com o de trás sem contar ausência, e dá para desfazer", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    const b = await entrar(bar, "Bia");
    await entrar(bar, "Caio");
    assert.equal(await acao(bar, a.id, "descer"), "ok");
    assert.deepEqual(await aguardando(bar), ["Bia", "Ana", "Caio"]);
    assert.equal((await painel(bar)).find((g) => g.id === a.id)!.ausencias, 0);
    assert.equal(await acao(bar, a.id, "desfazer"), "ok");
    assert.deepEqual(await aguardando(bar), ["Ana", "Bia", "Caio"]);
    await acao(bar, b.id, "descer");
    assert.equal(await acao(bar, b.id, "descer"), "ultimo");
    assert.deepEqual(await aguardando(bar), ["Ana", "Caio", "Bia"]);
  });

  test("juntar cadastros leva a fila junto; encerrar todos limpa", async () => {
    const bar = await criarBar();
    const a = await entrar(bar, "Ana");
    const b = await entrar(bar, "Ana");
    const { data } = await banco.from("fila_entradas").select("id, cliente_id").eq("estabelecimento_id", bar);
    const de = (id: string) => data!.find((e) => e.id === id)!.cliente_id;
    assert.equal(await rpc("juntar_clientes", { p_estab: bar, p_manter: de(a.id), p_remover: [de(b.id)], p_por: "dono" }), "ok");
    const depois = await banco.from("fila_entradas").select("cliente_id, status").eq("id", b.id).single();
    assert.deepEqual(depois.data, { cliente_id: de(a.id), status: "removido" });
    assert.equal(await rpc<number>("fila_encerrar_todos", { p_estab: bar }), 1);
    assert.deepEqual(await painel(bar), []);
  });
});
