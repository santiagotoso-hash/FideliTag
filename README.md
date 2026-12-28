# FideliTag

Produto da **LitoCode** para bares e restaurantes: o cliente encosta o celular numa tag NFC (ou lê um QR code) e abre a página da casa, com cardápio, cartão fidelidade, avaliação, contatos e, como adicional, a fila de espera.

- **Produção:** <https://fidelitag-seven.vercel.app>
- **Código:** <https://github.com/santiagotoso-hash/FideliTag>
- **Briefing:** [PROJETO.md](PROJETO.md) · carimbo: [CARIMBO.md](CARIMBO.md) · protótipo original: `mvp-nfc-mesa.html`

## Sumário

1. [Tecnologia](#tecnologia)
2. [Quem usa e onde](#quem-usa-e-onde)
3. [Rodar localmente](#rodar-localmente)
4. [Publicar](#publicar)
5. [Acessos e senhas](#acessos-e-senhas)
6. [Tags e QR codes](#tags-e-qr-codes)
7. [Carimbo e fidelidade](#carimbo-e-fidelidade)
8. [Painel do dono](#painel-do-dono)
9. [Painel do superadmin](#painel-do-superadmin)
10. [Fila Digital](#fila-digital-módulo-adicional)
11. [WhatsApp](#whatsapp)
12. [Segurança e privacidade](#segurança-e-privacidade)
13. [Problemas comuns](#problemas-comuns)
14. [Limites e pendências](#limites-e-pendências)

## Tecnologia

- Next.js 16 (App Router) e React 19, com CSS próprio. Atenção: esta versão do Next difere das anteriores (ver [AGENTS.md](AGENTS.md)).
- Supabase: Postgres, Auth e Storage. As regras sensíveis a concorrência ficam em funções no banco.
- Hospedagem na Vercel (região `gru1`, São Paulo).
- Node 24; testes com `node --test`.

| Pasta | Conteúdo |
|---|---|
| `src/app` | páginas, rotas e ações do servidor |
| `src/components` | componentes de tela (`painel/`, `admin/`, `fila/`) |
| `src/lib` | regras, acesso ao banco e utilitários |
| `supabase/migrations` | estrutura e funções do banco |
| `scripts` | criar admin, dono e restaurante de demonstração |
| `tests` | testes automáticos |

## Quem usa e onde

| Quem | Endereço | Como entra |
|---|---|---|
| Cliente | `/e/<slug>` | sem senha; cadastro com nome, WhatsApp e aniversário |
| Garçom | `/garcom/<slug>` | nome e PIN de 4 a 6 números |
| Recepção (quem organiza a fila) | `/recepcao/<slug>` | o mesmo nome e PIN |
| Dono e supervisores | `/painel` | e-mail e senha |
| Superadmin (LitoCode) | `/admin` | e-mail e senha |

`<slug>` é o endereço do restaurante, por exemplo `cantina-sol-e-brasa`. Login de admin **não** entra em `/painel` (aparece "Sem acesso"): use `/admin` e o botão **Entrar no painel do dono**.

## Rodar localmente

Precisa de Node 24 e Docker Desktop aberto.

O Docker só é usado **no computador de desenvolvimento**: o `npm run db:start` sobe nele o Supabase local (Postgres, login, arquivos, API e Studio), cada parte num container. O site publicado não depende dele, pois roda na Vercel com o Supabase na nuvem.

```bash
npm install
npm run db:start          # primeira vez baixa as imagens; aplica as migrações e o seed
cp .env.example .env.local
npx supabase status       # copie "Secret key" e "Publishable key" para o .env.local
npm run dev               # http://localhost:3000
```

| Comando | O que faz |
|---|---|
| `npm run dev` / `build` / `start` | desenvolvimento, compilação e execução |
| `npm test` | testes; os do banco só rodam com o Supabase local ligado |
| `npm run typecheck` | confere os tipos |
| `npm run db:start` / `db:stop` | liga e desliga o banco local |
| `npm run db:reset` | **apaga** o banco local e recria com o seed |
| `npx supabase migration up` | aplica só as migrações novas, sem apagar dados |

O Supabase Studio local fica em <http://localhost:54323>. Para usar o pgAdmin no lugar dele: host `127.0.0.1`, porta `54322`, banco, usuário e senha `postgres`. Mudança de estrutura vai sempre em arquivo de migração; o que for alterado à mão não chega à produção e se perde no `db:reset`.

Exemplos com os dados do seed (restaurante `boteco-ventania`):

- Mesa 7: <http://localhost:3000/t/mesa0007?u=04A1B2C3D4E5F7&c=000001> (aumente `c` a cada teste; são 6 dígitos hexadecimais)
- QR code (sem UID e contador): <http://localhost:3000/t/mesa0007>
- Chaveiro do garçom: <http://localhost:3000/c/boteco-ventania/G01> (garçom em `/garcom/boteco-ventania`, PIN 1234)

### Testar pelo celular

Use o IP do computador na rede (ex.: `http://192.168.0.10:3000`), com o celular no mesmo Wi-Fi, e coloque esse IP em `allowedDevOrigins` no [next.config.ts](next.config.ts). Sem isso a tela aparece, mas os botões não respondem. Com o banco local, as imagens passam pela rota `/storage/...` do próprio site.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `SUPABASE_URL` | endereço do projeto |
| `SUPABASE_SECRET_KEY` | chave secreta, usada só no servidor (ignora o RLS) |
| `SUPABASE_PUBLISHABLE_KEY` | chave pública, usada no login dos painéis |
| `WHATSAPP_CHAVE` | 32 bytes em base64; cifra as chaves de WhatsApp dos restaurantes |
| `CRON_SECRET` | mínimo 16 letras; protege o agendador de aniversários |

Nunca use o prefixo `NEXT_PUBLIC_` nessas variáveis. Se `WHATSAPP_CHAVE` mudar, as chaves salvas precisam ser digitadas de novo.

## Publicar

O projeto está ligado à Vercel: **todo envio para a `main` publica em produção**.

1. Se houver migração nova, aplique **antes** de enviar o código:
   ```bash
   npx supabase migration list --linked   # linhas com "Remote" vazio são as pendentes
   npx supabase db push --linked
   ```
2. Envie para a `main` (`git push origin main`).
3. Confira o deploy no painel da Vercel.

No plano gratuito, o Supabase **pausa o projeto** sem uso: o site para de funcionar e o `db push` dá erro de conexão. Reative no painel do Supabase (**Restore project**).

### Primeira instalação

1. Crie o projeto no Supabase, rode `npx supabase link` e `npx supabase db push --linked`. O `seed.sql` é só de exemplo e não vai para produção.
2. Na Vercel, defina as variáveis de ambiente acima.
3. No Supabase, desligue **Allow new users to sign up**.
4. Crie o primeiro admin e cadastre os restaurantes em `/admin`.
5. Para "Esqueci a senha":
   - **Authentication → SMTP:** um serviço de e-mail próprio (Resend, Brevo etc.). O envio padrão só entrega para a equipe do projeto.
   - **Authentication → URL Configuration:** `Site URL` com o endereço publicado.
   - **Authentication → Email Templates → Reset password:** colar `supabase/templates/recovery.html`.

## Acessos e senhas

Não há cadastro público de donos: a LitoCode cria cada acesso, pelo `/admin` ou pelos scripts.

```bash
npm run criar-admin -- voce@exemplo.com                     # cria ou redefine um superadmin
npm run criar-dono -- dono@bar.com slug-do-restaurante      # cria o login do dono
```

A senha gerada aparece **uma única vez**; o banco não permite recuperá-la, só gerar outra. Os scripts usam o `.env.local`; para agir na produção, rode com um arquivo que tenha as chaves de produção e apague-o depois:

```bash
node --env-file=.env.producao scripts/criar-admin.mjs voce@exemplo.com
```

Cada um troca a própria senha em **Ajustes** (dono) ou **Minha senha** (admin). O PIN do garçom é definido pelo dono em **Equipe**; a sessão dele dura 16 horas.

### Restaurante de demonstração

`node --env-file=<arquivo com SUPABASE_URL e SUPABASE_SECRET_KEY> scripts/criar-demo.mjs` cria a fictícia **Cantina Sol & Brasa** (`/e/cantina-sol-e-brasa`): capa, logomarca, cardápio, 8 mesas, um supervisor (senha mostrada uma vez) e 12 clientes. Não altera nada que já exista. Para remover, apague o restaurante no `/admin` ou no banco.

## Tags e QR codes

- **Mesa** (`/t/<codigo>`): abre a página do restaurante com o número da mesa e registra o toque. **Não dá carimbo.**
- **Chaveiro do garçom** (`/c/<slug>/G01`): cria o pedido de carimbo.
- **Entrada da fila** (`/e/<slug>/fila`): para quem tem o módulo.

A tag de balcão foi retirada das telas; links de balcão já gravados continuam abrindo a página.

### Gravar as tags

A NTAG213, quando espelha UID e contador juntos, escreve um bloco único de 21 caracteres: `UID` (14) + `x` + `contador` (6). Por isso o link da tag deve ser:

```
https://<dominio>/t/<codigo>?m=00000000000000x000000
```

O chip sobrescreve os zeros a cada leitura. A rota também aceita `?u=...&c=...`. **Teste uma tag no NFC Tools antes de gravar e travar o lote.** O QR code usa o link sem parâmetros. Tags sem espelhamento usam o link fixo.

Os QR codes (PNG para imprimir, SVG para gráfica) estão em **QR codes** no painel e em `/garcom/<slug>/qrcodes`. Gere sempre pelo **site publicado**, senão o código aponta para o seu computador.

Todo toque é gravado em `toques`. Ele é `valido` só se o UID bate com o da tag e o contador é maior que o último aceito; senão `motivo` diz o porquê. Em qualquer caso o cliente chega à página.

## Carimbo e fidelidade

O link do chaveiro **não prova nada sozinho**: cria um pedido que vale 5 minutos, e o carimbo só existe quando o garçom dono do chaveiro (ou o dono) aprova.

- O garçom entra em `/garcom/<slug>`; a tela precisa ficar aberta para tocar o som.
- Sem NFC, o cliente digita no cartão o código impresso no chaveiro.
- 1 carimbo por dia, no fuso do restaurante, e dentro do horário de funcionamento (com 1 hora de tolerância).
- Cartela completa gera um código de 4 dígitos para o resgate.
- **Carimbo automático** (opcional, por restaurante): nasce na hora ao encostar no chaveiro. Risco: quem ler o link carimba de qualquer lugar, uma vez por dia. O código digitado continua exigindo aprovação.

A tela de quem pediu o carimbo mostra a logo da casa e anima o carimbo novo quando o garçom aprova.

Quando um cliente completa a cartela, dono e supervisores veem uma faixa amarela no painel (atualizada a cada 20 s) e a lista em **Avisos**.

## Painel do dono

| Aba | O que tem |
|---|---|
| Visão geral | aniversariantes da semana e toques por mesa e horário |
| Fila | só com o módulo ligado |
| Clientes | promoções, lista com as datas das visitas, exportação em CSV e junção de duplicados |
| Carimbos | pedidos, resgate e relatório |
| Avisos | cartelas completadas |
| Equipe | garçons, PINs e chaveiros |
| QR codes | página e mesas |
| Cardápio e fidelidade | cardápio (ou o link do cardápio online que a casa já tem), meta, prêmio e modo do carimbo |
| WhatsApp | envio automático |
| Ajustes | logomarca, foto, dados, links, horários e senha |

Dono e supervisores têm o mesmo poder. O banco (RLS) limita cada login ao próprio restaurante.

**Promoções:** cada uma tem título, imagem e texto, e é enviada a quem aceitou receber, manualmente ou pela API. A caixa de aceite **já vem marcada** no cadastro e na entrada da fila; quem não quiser desmarca.

**Visitas:** um dia conta como visita quando o cliente encosta o celular (ou lê o QR code) já reconhecido, ou quando senta vindo da fila. Os dois no mesmo dia contam uma vez. Toque no número de visitas para ver as datas, que também saem no CSV.

**Duplicados:** o cliente é identificado pelo WhatsApp. Cadastros com o mesmo primeiro nome e aniversário aparecem como possíveis duplicados; ao juntar, visitas, carimbos, resgates, aparelhos e fila passam para o escolhido e os outros são apagados (irreversível, com registro em `juncoes_clientes`).

## Painel do superadmin

Em `/admin`, só para a equipe da LitoCode:

- **Restaurantes:** clientes, carimbos dos últimos 30 dias, acessos e último toque.
- **Novo restaurante:** nome, endereço, e-mail do dono e quantidade de mesas.
- **Página do restaurante:** renomear, desativar ou reativar, acessos ao painel, tags, QR codes, modo do carimbo, WhatsApp e **Fila Digital**.
- **Entrar no painel do dono:** mesmas permissões do dono, com faixa roxa e registro em `admin_visitas`.
- **Administradores:** quem mais acessa o `/admin`.

## Fila Digital (módulo adicional)

Lista de espera com aviso no celular. Vem **desligada**; só o superadmin liga. Desligada, as telas somem e o servidor recusa as operações.

| Quem | Onde |
|---|---|
| Cliente | `/e/<slug>/fila` (QR code e tag NFC da entrada) |
| Recepção | `/recepcao/<slug>` (tela só com a fila; cadastre a pessoa em **Equipe**) |
| Garçom | `/garcom/<slug>/fila` |
| Dono e supervisores | `/painel/fila`; configurações e QR code em `/painel/fila/ajustes` |

### Como funciona

1. O funcionário **abre a fila** (ela começa fechada).
2. A tela de entrada mostra quantas mesas estão na frente (só os grupos já confirmados e ainda não chamados). O cliente informa nome, WhatsApp, aniversário (dia e mês) e quantidade de pessoas.
3. A recepção **confirma** (ou recusa) o pedido. Só então o grupo aparece na fila, na ordem em que se inscreveu, e o cliente vê a posição (o primeiro vê **Você é o próximo!**). Quem a recepção cadastra entra direto.
4. O funcionário **chama**. O celular toca, vibra e mostra a contagem do prazo, com os botões **Estou indo** e **Desistir**. Depois de **Estou indo**, a tela fica verde.
5. O funcionário marca **Chegou**, **+tempo** (uma vez por chamada), **Não veio** ou **Remover**, com **Desfazer** por alguns segundos.

### Regras

- Enquanto o grupo espera, a recepção pode usar **Descer** (troca com o de trás, sem contar ausência nem avisar o celular, com **Desfazer**), e o próprio cliente pode mudar a quantidade de pessoas.
- **Chamar**, **Descer**, **Remover** e **Recusar** pedem confirmação no próprio cartão.
- A ordem é por chegada. **Não veio** soma uma ausência e o grupo cai uma posição.
- Prazo vencido **nunca** derruba ninguém: o cartão fica vermelho e o funcionário decide.
- Um WhatsApp só tem uma entrada ativa por restaurante.
- "Mesa para quantas pessoas?" destaca o primeiro grupo que cabe; quem chama é o funcionário.
- Quem está sem celular é cadastrado pelo funcionário, com WhatsApp opcional.
- Fila fechada não aceita entradas, mas quem está continua. **Encerrar todos** limpa a fila.
- Na tela da recepção, os cartões deslizam quando a lista muda; em telas largas (tablet) ficam em duas colunas.
- No painel, o chamado aparece como **Visto**, **Está vindo** ou **Sem sinal** (sem confirmação em cerca de 15 s).

### Configurações

| Configuração | Padrão |
|---|---|
| Prazo para chegar | 5 min |
| Tempo extra | 3 min |
| Ausências até sugerir remoção | 2 |
| Máximo de pessoas por grupo | 20 |
| Exigir código do dia | desligado; quando ligado, o código é sorteado a cada dia e pode ser trocado |
| Canais de aviso | página do cliente e WhatsApp manual |

### Técnica

- Tabelas `fila_config`, `fila_entradas`, `fila_chamadas` e `fila_avisos`, acessadas só pelo servidor.
- Ordem, transições e chamada única ficam em funções no banco, que travam a fila do restaurante: dois funcionários ao mesmo tempo não geram chamada dupla.
- O aviso ao cliente sai de um ponto único, `avisarCliente` ([src/lib/fila-avisos.ts](src/lib/fila-avisos.ts)). As telas consultam o servidor a cada 3 s.
- A entrada usa o mesmo cadastro da fidelidade (`clientes`), com o aniversário. O aparelho **não** passa a ser reconhecido na fidelidade. Se o número ainda não era cadastrado, o nome digitado na fila fica no cadastro.

### Limites da fila

- Com o celular bloqueado ou em outro aplicativo, o aviso pode não tocar: use o WhatsApp.
- A tela sempre acesa exige HTTPS. O iPhone não vibra, e a chave de silencioso pode calar o som.
- API oficial do WhatsApp, notificação push, relatórios, estimativa de espera, reservas e mapa de mesas ficaram fora desta versão.

## WhatsApp

**Manual (sem configuração):** promoções em Clientes e chamada na fila abrem o `wa.me` com a mensagem pronta; a pessoa toca em enviar.

**Automático (opcional):** cada restaurante contrata o serviço e entrega a chave, pela **Z-API** (simples, não oficial, risco de bloqueio do número em rajadas) ou pela **API oficial da Meta** (exige modelos aprovados e é cobrada). A chave é guardada cifrada (AES-256-GCM) e nunca volta para a tela.

- **Promoções:** lotes de 20, 1 por segundo, sem repetir para quem já recebeu.
- **Aniversário:** uma vez por ano, só para quem aceitou promoções, todo dia às 9h de Brasília (`vercel.json` → `/api/cron/whatsapp`).
- **Cartela completa:** prêmio e código de 4 dígitos.

Variáveis dos modelos da Meta, em ordem: promoção {{1}} nome, {{2}} mensagem, {{3}} link; aniversário {{1}} nome, {{2}} restaurante; prêmio {{1}} nome, {{2}} restaurante, {{3}} código, {{4}} prêmio.

## Segurança e privacidade

- RLS ligado em todas as tabelas; a chave pública não lê dados de clientes nem da fila sem login autorizado.
- Cookies `httpOnly`; dos tokens de aparelho e de sessão do garçom só se guarda o hash. O token do link da fila é guardado como está, para montar a mensagem do WhatsApp.
- Limite de tentativas no PIN do garçom, no pedido de carimbo e na entrada da fila.
- A política de privacidade fica em `/e/<slug>/privacidade` e ainda é um **rascunho**.
- Nunca versione `.env.local` nem anotações de senha.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `fetch failed` nos scripts | banco local desligado (`npm run db:start`) |
| Contêiner `kong` parado depois de mover a pasta | `npx supabase stop` e `npm run db:start` (os dados ficam) |
| `db push` com "connection timeout" | projeto pausado no Supabase |
| Botões sem resposta pelo IP da rede | IP fora de `allowedDevOrigins` |
| "A tree hydrated but…" em desenvolvimento | extensão ou preenchimento automático do navegador alterou a página; inofensivo |
| "Sem acesso" no `/painel` | login de admin ou sem restaurante vinculado |

## Limites e pendências

- UID e contador vão em texto aberto: quem souber o UID consegue montar um link falso. A NTAG213 não assina o link (a NTAG 424 DNA assina). Um contador falso muito alto trava a tag até alguém zerar `tags.ultimo_contador`.
- Sem confirmação por código, quem digitar o número de outra pessoa no cadastro da fidelidade é reconhecido como ela.
- Falta limite de tentativas no cadastro da fidelidade.
- A caixa de promoções pré-marcada em geral **não vale como consentimento pela LGPD**. Vale incluir esse ponto na revisão jurídica.
- Falta a revisão jurídica da política de privacidade, incluindo por quanto tempo guardar os nomes da fila (hoje não há prazo).
- Falta testar a fila e a fidelidade no Chrome do Android e no Safari do iPhone, pelo site publicado, incluindo o chaveiro NFC de verdade.
