// Cria o restaurante fictício "Cantina Sol & Brasa" para demonstração: capa, logomarca, cardápio completo,
// mesas/balcão, um login de supervisor e alguns clientes com carimbos. Uso:
//   node --env-file=<arquivo com SUPABASE_URL e SUPABASE_SECRET_KEY> scripts/criar-demo.mjs
// Não mexe em nada que já exista: se o endereço já estiver em uso, para. A senha do supervisor só aparece aqui, uma vez.
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) sair("Defina SUPABASE_URL e SUPABASE_SECRET_KEY (use --env-file).");
const banco = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const SLUG = "cantina-sol-e-brasa";
const EMAIL = "supervisor@solebrasa.test";
const NOME = "Cantina Sol & Brasa";

function sair(msg) {
  console.error(msg);
  process.exit(1);
}

const CARDAPIO = [
  {
    cat: "Entradas",
    itens: [
      ["Bruschetta de tomate e manjericão", "4 fatias de pão italiano com tomate confit, manjericão e azeite.", 24],
      ["Provolone à milanesa", "Queijo provolone empanado, crocante por fora e derretido por dentro, com geleia de pimenta.", 38],
      ["Bolinho de costela", "8 unidades de bolinho de costela desfiada com mandioca, acompanha molho barbecue.", 36],
      ["Mandioca frita com bacon", "Mandioca cremosa frita na hora, coberta com bacon crocante.", 32],
      ["Carpaccio de filé", "Lâminas de filé mignon, alcaparras, parmesão e rúcula.", 46],
      ["Camarão ao alho", "Camarões salteados no alho e azeite, acompanha pão de alho.", 58],
    ],
  },
  {
    cat: "Grelhados na brasa",
    itens: [
      ["Picanha na brasa (400 g)", "Serve 2 pessoas. Acompanha arroz, farofa, vinagrete e batata rústica.", 119.9],
      ["Fraldinha grelhada", "Corte macio grelhado no ponto, com arroz, feijão tropeiro e vinagrete.", 98],
      ["Costela de boi", "Assada lentamente por 10 horas, com mandioca cozida e vinagrete.", 79.9],
      ["Linguiça artesanal", "Linguiça de pernil na brasa com pão e vinagrete.", 42],
      ["Frango na brasa (meio)", "Meio frango marinado em ervas, com batata rústica e farofa.", 54],
      ["Salmão grelhado", "Posta de salmão com legumes grelhados e purê de batata baroa.", 89.9],
    ],
  },
  {
    cat: "Massas",
    itens: [
      ["Spaghetti à carbonara", "Massa fresca, gema, pecorino e bacon crocante.", 59],
      ["Fettuccine ao pesto", "Molho pesto de manjericão e castanhas, com tomates assados.", 56],
      ["Lasanha à bolonhesa", "Camadas de massa, molho bolonhesa e queijo gratinado.", 62],
      ["Nhoque de batata ao sugo", "Nhoque caseiro com molho de tomate fresco e manjericão.", 54],
      ["Risoto de cogumelos", "Arroz arbóreo, mix de cogumelos e parmesão.", 68],
    ],
  },
  {
    cat: "Pizzas",
    itens: [
      ["Margherita", "Molho de tomate, muçarela de búfala, manjericão e azeite.", 54],
      ["Calabresa acebolada", "Calabresa fatiada, cebola e azeitonas.", 58],
      ["Quatro queijos", "Muçarela, provolone, gorgonzola e parmesão.", 64],
      ["Portuguesa", "Presunto, ovos, cebola, pimentão e azeitonas.", 62],
      ["Frango com catupiry", "Frango desfiado temperado e catupiry original.", 60],
    ],
  },
  {
    cat: "Pratos do dia",
    itens: [
      ["Feijoada completa (sábado)", "Feijão preto com carnes selecionadas, arroz, couve, farofa e laranja.", 49.9],
      ["Moqueca de peixe", "Peixe branco, leite de coco, dendê e pimentões, com arroz e pirão.", 92],
      ["Strogonoff de filé", "Filé mignon em molho cremoso, arroz branco e batata palha.", 58],
      ["Parmegiana de frango", "Filé de frango empanado, molho de tomate e queijo gratinado, com arroz e fritas.", 52],
    ],
  },
  {
    cat: "Sobremesas",
    itens: [
      ["Petit gâteau", "Bolo quente de chocolate com sorvete de creme.", 32],
      ["Pudim da casa", "Receita da vovó, com calda de caramelo.", 18],
      ["Tiramisù", "Camadas de biscoito, café e creme de mascarpone.", 28],
      ["Brownie com sorvete", "Brownie de chocolate meio amargo com sorvete de baunilha.", 29],
      ["Sorvete (2 bolas)", "Escolha entre creme, chocolate e morango.", 16],
    ],
  },
  {
    cat: "Bebidas",
    itens: [
      ["Água mineral", "Com ou sem gás, 500 ml.", 6],
      ["Refrigerante lata", "Cola, guaraná ou limão, 350 ml.", 8],
      ["Suco natural", "Laranja, abacaxi com hortelã ou maracujá, 400 ml.", 12],
      ["Limonada suíça", "Limão, leite condensado e gelo, 500 ml.", 14],
      ["Chope pilsen 300 ml", "Gelado, tirado na hora.", 9.5],
      ["Chope pilsen 500 ml", "Gelado, tirado na hora.", 14],
      ["Cerveja long neck", "Pilsen ou puro malte, 330 ml.", 12],
      ["Vinho tinto (taça)", "Seleção da casa, 150 ml.", 22],
      ["Vinho tinto (garrafa)", "Seleção da casa, 750 ml.", 89],
    ],
  },
  {
    cat: "Drinks",
    itens: [
      ["Caipirinha de limão", "Cachaça, limão, açúcar e gelo.", 24],
      ["Caipirinha de frutas", "Morango, maracujá ou abacaxi.", 27],
      ["Mojito", "Rum, hortelã, limão, açúcar e água com gás.", 30],
      ["Gin tônica", "Gin, água tônica, limão siciliano e zimbro.", 32],
      ["Aperol Spritz", "Aperol, espumante, água com gás e laranja.", 34],
      ["Moscow Mule", "Vodca, suco de limão e espuma de gengibre.", 32],
    ],
  },
  {
    cat: "Cafés",
    itens: [
      ["Café expresso", "Grãos selecionados, 50 ml.", 7],
      ["Cappuccino", "Expresso, leite vaporizado e canela.", 12],
      ["Chá", "Camomila, erva-doce ou hortelã.", 9],
    ],
  },
];

// Clientes de demonstração: [nome, whatsapp, aniversário (dias a partir de hoje, ou null), aceita promoções, carimbos antes do resgate, resgatou, carimbos depois]
const CLIENTES = [
  ["Ana Beatriz Moura", 1, 2, true, 8, true, 3],
  ["Carlos Eduardo Lima", 2, 4, true, 0, false, 7],
  ["Fernanda Souza", 3, 9, true, 0, false, 5],
  ["Rafael Tavares", 4, 40, false, 0, false, 4],
  ["Juliana Prado", 5, 0, true, 0, false, 8],
  ["Marcos Vinícius Rocha", 6, 63, false, 0, false, 2],
  ["Patrícia Lemos", 7, 120, true, 0, false, 6],
  ["Bruno Cardoso", 8, 200, true, 0, false, 1],
  ["Camila Duarte", 9, 5, true, 0, false, 3],
  ["Thiago Nogueira", 10, 90, false, 0, false, 2],
  ["Larissa Menezes", 11, 150, true, 0, false, 4],
  ["Gustavo Pires", 12, 250, false, 0, false, 1],
];

const existente = await banco.from("estabelecimentos").select("id").eq("slug", SLUG).maybeSingle();
if (existente.error) sair(existente.error.message);
if (existente.data) sair(`O restaurante "${SLUG}" já existe. Nada foi alterado.`);

let id;
let usuarioId;
async function desfazer(motivo) {
  if (usuarioId) await banco.auth.admin.deleteUser(usuarioId);
  if (id) await banco.from("estabelecimentos").delete().eq("id", id);
  sair(`Não deu certo (${motivo}). O que foi criado foi desfeito.`);
}

const novo = await banco
  .from("estabelecimentos")
  .insert({
    slug: SLUG,
    nome: NOME,
    slogan: "Brasa acesa, mesa cheia",
    whatsapp: "5571999991778",
    meta_fidelidade: 8,
    premio: "Sobremesa da casa por nossa conta",
    cardapio: CARDAPIO,
  })
  .select("id")
  .single();
if (novo.error) sair(novo.error.message);
id = novo.data.id;

// Imagens
const aqui = new URL("./demo/", import.meta.url);
const logoPath = `${id}/logo-${randomUUID()}.png`;
const fotoPath = `${id}/foto-${randomUUID()}.jpg`;
for (const [caminho, arquivo, tipo] of [
  [logoPath, "logo.png", "image/png"],
  [fotoPath, "capa.jpg", "image/jpeg"],
]) {
  const envio = await banco.storage.from("imagens").upload(caminho, await readFile(new URL(arquivo, aqui)), { contentType: tipo, cacheControl: "31536000" });
  if (envio.error) await desfazer("envio da imagem: " + envio.error.message);
}
{
  const { error } = await banco.from("estabelecimentos").update({ logo_path: logoPath, foto_path: fotoPath }).eq("id", id);
  if (error) await desfazer(error.message);
}

// Mesas e balcão
const tags = [{ estabelecimento_id: id, tipo: "balcao" }, ...Array.from({ length: 8 }, (_, i) => ({ estabelecimento_id: id, tipo: "mesa", mesa_numero: i + 1 }))];
const inseridas = await banco.from("tags").insert(tags).select("id, tipo");
if (inseridas.error) await desfazer(inseridas.error.message);
const balcao = inseridas.data.find((t) => t.tipo === "balcao").id;

// Supervisor
const senha = randomBytes(9).toString("base64url");
const login = await banco.auth.admin.createUser({ email: EMAIL, password: senha, email_confirm: true });
if (login.error) await desfazer("login: " + login.error.message);
usuarioId = login.data.user.id;
{
  const { error } = await banco.from("donos").insert({ user_id: usuarioId, estabelecimento_id: id });
  if (error) await desfazer(error.message);
}

// Clientes de demonstração, com visitas e carimbos nos últimos dias
const hoje = new Date();
const HORAS = [12, 13, 19, 19, 20, 20, 20]; // horário de Brasília (UTC-3): sempre o mesmo dia no UTC
let sorteio = 0;
const diaDe = (atras) => new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() - atras, HORAS[sorteio++ % HORAS.length] + 3, (sorteio * 7) % 60, 0));
const aniversario = (dias) => {
  if (dias === null) return {};
  const d = new Date(hoje.getTime() + dias * 86400000);
  return { aniversario_dia: d.getUTCDate(), aniversario_mes: d.getUTCMonth() + 1 };
};
for (const [nome, n, anivDias, aceita, antes, resgatou, depois] of CLIENTES) {
  const whatsapp = `55719000000${String(n).padStart(2, "0")}`;
  const c = await banco
    .from("clientes")
    .insert({ estabelecimento_id: id, nome, whatsapp, ...aniversario(anivDias), aceita_promocoes: aceita, consentimento_em: aceita ? new Date().toISOString() : null })
    .select("id")
    .single();
  if (c.error) await desfazer(c.error.message);
  const total = antes + depois;
  // dias distintos, do mais antigo ao mais recente, espalhados em ~60 dias
  const passo = total > 1 ? Math.max(1, Math.floor(55 / total)) : 1;
  const dias = Array.from({ length: total }, (_, i) => 2 + (total - 1 - i) * passo);
  for (const [i, atras] of dias.entries()) {
    const quando = diaDe(atras).toISOString();
    const toque = await banco.from("toques").insert({ tag_id: balcao, cliente_id: c.data.id, valido: true, criado_em: quando }).select("id").single();
    if (toque.error) await desfazer(toque.error.message);
    const carimbo = await banco.from("carimbos").insert({ cliente_id: c.data.id, estabelecimento_id: id, toque_id: toque.data.id, criado_em: quando, dia: quando.slice(0, 10) });
    if (carimbo.error) await desfazer(carimbo.error.message);
    if (resgatou && i === antes - 1) {
      const resgate = await banco.from("resgates").insert({ cliente_id: c.data.id, estabelecimento_id: id, criado_em: new Date(new Date(quando).getTime() + 600000).toISOString() });
      if (resgate.error) await desfazer(resgate.error.message);
    }
  }
  // Cartela completa: gera o código do prêmio, como acontece de verdade.
  if (depois >= 8) await banco.rpc("codigo_do_premio", { p_cliente: c.data.id });
}

console.log(`Restaurante criado: ${NOME}
  página do cliente: /e/${SLUG}
  painel (supervisor): /painel
  e-mail: ${EMAIL}
  senha:  ${senha}
A senha não será mostrada de novo (dá para trocar em "Minha senha" no painel ou pelo /admin).`);
