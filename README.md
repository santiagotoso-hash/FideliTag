# FideliTag

Produto da LitoCode.

Next.js + Supabase. Briefing em [PROJETO.md](PROJETO.md); o protótipo original continua em `mvp-nfc-mesa.html`.

## Rodar localmente

Precisa de Node 24 e Docker Desktop aberto.

```bash
npm install
npm run db:start          # primeira vez baixa as imagens; aplica migração e seed
cp .env.example .env.local
npx supabase status       # copie "Secret key" e "Publishable key" para o .env.local
npm run dev
```

Toques de exemplo (aumente o contador `c` a cada teste; são 6 dígitos hexadecimais):

- Mesa 7: <http://localhost:3000/t/mesa0007?u=04A1B2C3D4E5F7&c=000001>
- Chaveiro do garçom: <http://localhost:3000/c/boteco-ventania/G01> (garçom em `/garcom/boteco-ventania`, PIN 1234)
- QR code (sem UID e contador): <http://localhost:3000/t/mesa0007>

`npm run db:reset` zera o banco. `npm test` e `npm run typecheck` conferem o código.

## Gravar as tags

A NTAG213, quando espelha UID e contador juntos, escreve um bloco único de 21 caracteres:
`UID` (14) + `x` + `contador` (6). Por isso o link da tag deve ser:

```
https://<dominio>/t/<codigo>?m=00000000000000x000000
```

O chip sobrescreve os zeros a cada leitura. A rota também aceita `?u=...&c=...`.
**Teste uma tag no NFC Tools antes de gravar e travar o lote.**

O QR code usa o link sem parâmetros (`/t/<codigo>`): abre a página, mas não vale carimbo.

## Como o toque é tratado

Todo toque é gravado em `toques`. O toque é `valido` só se o UID bate com o da tag e o contador é
maior que o último aceito; senão `motivo` diz o porquê. Em qualquer caso o cliente chega à página.

## Carimbo

O chaveiro tem um link fixo, `/c/<slug>/G01`, e **não prova nada sozinho**: cria um pedido que vale 5 minutos.
O carimbo só existe quando o garçom dono do chaveiro (ou o dono do bar) aprova.

- Garçom: `/garcom/<slug>`, entra com nome e PIN. A tela precisa ficar aberta para tocar o som.
- Dono: abas **Carimbos** (pedidos, resgate, relatório) e **Equipe** (garçons e chaveiros); horários em **Ajustes**.
- Sem NFC: no cartão, o cliente digita o código impresso no chaveiro.
- 1 carimbo por dia (fuso do estabelecimento); resgate com código de 4 dígitos.
- **Carimbo automático (opcional, por restaurante):** em Cardápio e fidelidade (ou no admin), o carimbo nasce na hora ao encostar no chaveiro, sem
  aprovação. Continuam valendo 1 por dia e o horário. Risco: quem ler o link do chaveiro carimba de qualquer lugar, uma vez por dia. Quem digita o
  código (sem NFC) segue precisando da aprovação do garçom.

Chaveiros NXP com espelhamento podem virar uma validação extra no futuro (`tags.uid` e `ultimo_contador`
continuam no banco, e `src/lib/toque.ts` já lê os parâmetros); hoje a rota `/c` não os confere.

## Painel do dono

Em `/painel`: aniversariantes da semana, toques por local e horário, lista e exportação de clientes, promoção com imagem (envio um a um pelo WhatsApp),
cardápio e fidelidade, **QR codes das mesas e da página** (baixar em PNG para imprimir ou SVG para gráfica; o garçom tem os mesmos em `/garcom/<slug>/qrcodes`); em Ajustes, logomarca, foto, dados, links e senha. Não há cadastro público; a LitoCode cria cada acesso:

```bash
npm run criar-dono -- dono@bar.com boteco-ventania   # mostra a senha uma única vez
```

## Painel de superadmin (LitoCode)

Em `/admin`, só para a equipe da LitoCode (tabela `superadmins`; donos de bar não entram):

- **Restaurantes:** lista com clientes, carimbos dos últimos 30 dias, acessos e último toque.
- **Novo restaurante:** nome, endereço da página (`/e/<slug>`), e-mail do dono e quantidade de mesas. Cria o restaurante, o login do dono
  (senha provisória mostrada uma única vez) e as tags de mesa.
- **Página do restaurante:** renomear, desativar/reativar (sai do ar sem apagar nada), acessos ao painel (criar, nova senha, remover; vários por
  restaurante, para dono e supervisores) e tags (criar as que faltam, link para gravar, QR code, UID).
- **Administradores:** quem mais tem acesso ao `/admin` (criar, nova senha, remover). A própria senha se troca em **Minha senha** (`/admin/conta`).

O primeiro admin nasce por script (depois, os outros se criam na própria tela):

```bash
npm run criar-admin -- voce@litocode.com   # mostra a senha uma única vez; rodar de novo redefine a senha
```

## Esqueci a senha (configurar no Supabase de produção)

O envio padrão do Supabase só entrega para e-mails da própria equipe do projeto. Para os donos de bar:

1. **Authentication → SMTP**: ligar um serviço de e-mail próprio (Resend, Brevo etc.).
2. **Authentication → URL Configuration**: `Site URL` = endereço do site publicado.
3. **Authentication → Email Templates → Reset password**: colar `supabase/templates/recovery.html`.

## Produção

1. Crie o projeto no Supabase e rode `npx supabase link` e `npx supabase db push`.
   O `seed.sql` é só de exemplo e não vai para produção.
2. Crie o primeiro admin (`npm run criar-admin`, com as chaves de produção no ambiente) e cadastre restaurantes e tags em `/admin`.
3. Defina `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `SUPABASE_PUBLISHABLE_KEY` na hospedagem do Next.js.
4. No painel do Supabase, desligue "Allow new users to sign up".

## Feito e pendente

Feito: tabelas, rota `/t/<codigo>`, página do estabelecimento, cadastro e reconhecimento do cliente, carimbo com aprovação do garçom e resgate, painel do dono, painel de superadmin (restaurantes, acessos e tags).

Pendente: revisão jurídica da política de privacidade, limite de tentativas no cadastro.

## Limites conhecidos

- UID e contador vão em texto aberto: quem souber o UID consegue montar um link falso. A NTAG213 não
  assina o link (a NTAG 424 DNA assina). Um contador falso muito alto também trava a tag até alguém
  zerar `tags.ultimo_contador`.
- Sem confirmação por código (fase 2), quem digitar o número de outra pessoa é reconhecido como ela.
- Cadastro duplicado: o cliente é identificado pelo WhatsApp. Se alguém cadastrar o mesmo primeiro nome e aniversário com outro número, aparece um aviso
  ("terminado em 1234") com a opção de corrigir ou "Cadastrar mesmo assim". É só um aviso: sem confirmação por código, não dá para impedir de vez.
- Nome, WhatsApp e aniversário (dia e mês) são obrigatórios no cadastro.
- Juntar duplicados: em Clientes, o dono/supervisor vê "Possíveis cadastros duplicados" (mesmo primeiro nome + aniversário), escolhe qual manter e junta. Visitas, carimbos, resgates e aparelhos passam para o escolhido e os outros são apagados (irreversível; fica registro em `juncoes_clientes`). Exige a migration `20261217000000_juntar_clientes.sql`.


## WhatsApp automático (API)

Cada restaurante contrata o próprio serviço e entrega a chave: **Z-API** (simples, não oficial, risco de banimento do número se houver rajada de mensagens) ou **API oficial da Meta** (sem risco de banimento, mas exige modelos de mensagem aprovados e é cobrada pela Meta). A chave é configurada pelo dono em **WhatsApp** (painel) ou pelo superadmin em /admin → restaurante, e é guardada **cifrada** (AES-256-GCM); nunca volta para a tela.

O que envia (cada um liga/desliga):
- **Promoções**: botão "Enviar pelo WhatsApp automático" em Clientes; só para quem aceitou; lotes de 20 (clique de novo para continuar), 1 por segundo, sem repetir para quem já recebeu.
- **Aniversário**: automático, 1 vez por ano por cliente, só para quem aceitou promoções. Roda todo dia às 9h (Brasília) pelo agendador da Vercel (`vercel.json` → `/api/cron/whatsapp`).
- **Cartela completa**: avisa o prêmio e o código de 4 dígitos assim que o carimbo que completa é aprovado (pelo garçom ou automático).

Na Meta, cada mensagem usa um modelo aprovado; as variáveis do corpo são, em ordem: promoção {{1}} nome, {{2}} mensagem, {{3}} link; aniversário {{1}} nome, {{2}} restaurante; prêmio {{1}} nome, {{2}} restaurante, {{3}} código, {{4}} prêmio.

Variáveis de ambiente (Vercel e `.env.local`): `WHATSAPP_CHAVE` (32 bytes em base64; **se for trocada, as chaves salvas deixam de abrir e precisam ser digitadas de novo**) e `CRON_SECRET` (mín. 16 letras; a Vercel o envia ao agendador). Migration: `20261218000000_whatsapp.sql`.

## Superadmin dentro do painel do restaurante

Em `/admin` → restaurante, o botão **Entrar no painel do dono** abre o painel daquele restaurante com as mesmas permissões do dono (para ajudar na configuração). Uma faixa roxa avisa que é uma visita, com o botão **Voltar ao admin**. O registro fica em `admin_visitas` (só 1 restaurante por vez; apagado ao voltar ou sair) e o RLS passa a valer para ele como para o dono: só enxerga aquele restaurante. Migration: `20261219000000_admin_visita.sql`.

## Restaurante de demonstração

`node --env-file=<arquivo com SUPABASE_URL e SUPABASE_SECRET_KEY> scripts/criar-demo.mjs` cria o restaurante fictício **Cantina Sol & Brasa** (`/e/cantina-sol-e-brasa`): capa e logomarca (em `scripts/demo/`), cardápio completo, 8 mesas, um supervisor (`supervisor@solebrasa.test`, senha gerada e mostrada uma vez) e 12 clientes com visitas e carimbos. Não altera nada que já exista (para se o endereço estiver em uso). Para remover: apague o restaurante em /admin ou pelo banco.

## Avisos no painel

Quando um cliente completa a cartela (carimbo aprovado pelo garçom ou automático), o sistema grava um aviso em `avisos` e mostra, para o dono e para todos os supervisores do restaurante, uma faixa amarela no topo do painel (atualizada a cada 20 s, sem recarregar) e a lista em **Avisos**. Cada login tem o seu "visto" (`avisos_visto`). Não depende de WhatsApp nem de e-mail. Um aviso por cartela. Migration: `20261220000000_avisos.sql`.

## Promoções

Cada promoção tem **título**, **imagem** e **texto**. Em Clientes, elas aparecem como cartões pequenos; ao tocar em um, abre ampliado, com o botão de envio aos clientes que aceitaram (manual pelo WhatsApp, ou automático se a API estiver ligada). O envio é controlado por promoção. As promoções antigas, sem título, aparecem como "Sem título". Migration: `20261221000000_promocao_titulo.sql`.

## Fila Digital (módulo adicional)

Lista de espera com aviso no celular. Vem **desligada**; só o superadmin liga, em `/admin` → restaurante. Desligada, as telas somem e o servidor recusa as operações.

| Quem | Onde |
|---|---|
| Cliente | `/e/<slug>/fila` (QR code e tag NFC da entrada) |
| Garçom ou recepção (login de garçom) | `/garcom/<slug>/fila` |
| Dono e supervisores | `/painel/fila`; configurações e QR code em `/painel/fila/ajustes` |

- A fila começa **fechada**: o funcionário abre. Fechada, não aceita entradas, mas quem está continua.
- O prazo vencido nunca derruba ninguém; quem decide é o funcionário. "Não veio" faz o grupo cair uma posição.
- O WhatsApp é manual (abre `wa.me` com a mensagem pronta). A API oficial e o push não foram implementados.
- O cliente entra no mesmo cadastro da fidelidade (tabela `clientes`), sem aniversário, e o aparelho dele **não** passa a ser reconhecido na fidelidade.
- As regras (ordem, transições, chamada única) ficam em funções no banco: migrations `20261227000000_fila.sql` e `20261227010000_fila_consentimento.sql`.
- **Publicar:** rode `npx supabase db push` **antes** de publicar o código; sem as tabelas, o admin e o painel dão erro.
- `tests/fila-banco.test.ts` só roda com o banco local ligado (`npm run db:start`); sem ele é pulado.

Limites: com o celular bloqueado ou o navegador em segundo plano o aviso pode não tocar (use o WhatsApp); tela sempre acesa exige HTTPS; o iPhone não vibra. Os nomes na fila ficam guardados, sem prazo para apagar.

No teste local pelo celular, o IP da rede precisa estar em `allowedDevOrigins` (`next.config.ts`).
