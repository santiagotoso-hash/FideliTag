# Projeto FideliTag: fidelidade por NFC para bares e restaurantes (LitoCode)

## O que é
Produto da LitoCode para bares e restaurantes. Cada mesa (e o balcão) tem uma tag NFC (NTAG213) com QR code de apoio. Quando o cliente encosta o celular, abre uma página do estabelecimento com:

- Cardápio
- Cartão fidelidade (carimbos por visita, prêmio na meta)
- Avaliação no Google
- WhatsApp do bar (mensagem já sai com o número da mesa)
- Instagram

Antes disso, o cliente faz um cadastro rápido (uma vez por aparelho): **nome, WhatsApp, aniversário (dia/mês) e consentimento opcional para promoções**. Há a opção "Só ver o cardápio" sem cadastro. A fidelidade exige cadastro.

Modelo de negócio: venda do kit (placas/adesivos com tag + QR) + mensalidade da plataforma (página, painel, disparos de WhatsApp).

## O que já existe
`mvp-nfc-mesa.html`: protótipo front-end em um único arquivo (HTML/CSS/JS puro), mobile-first. Tudo do cliente fica num objeto `C` de configuração no topo do script (nome, slogan, Instagram, WhatsApp, link de avaliação, meta e prêmio da fidelidade, cardápio). A mesa vem do link (`#mesa-7`). Cadastro e carimbos estão em `localStorage` só para demonstração; precisam ir para o back-end.

## O que construir agora

### 1. Back-end + banco
Stack sugerida: Next.js + Supabase (Postgres + auth para o painel). Alternativa: Firebase.

Tabelas mínimas:
- `estabelecimentos` (id, slug, nome, slogan, instagram, whatsapp, link_avaliacao, meta_fidelidade, premio, cardapio jsonb, ativo)
- `tags` (id, estabelecimento_id, tipo: mesa|balcao|carimbo, mesa_numero, uid, ultimo_contador, codigo_curto)
- `clientes` (id, estabelecimento_id, nome, whatsapp, aniversario_dia, aniversario_mes, aceita_promocoes, consentimento_em, criado_em) — único por (estabelecimento_id, whatsapp)
- `toques` (id, tag_id, cliente_id nullable, contador, criado_em, user_agent)
- `carimbos` (id, cliente_id, estabelecimento_id, toque_id, criado_em)
- `resgates` (id, cliente_id, estabelecimento_id, criado_em)

### 2. Redirecionamento das tags
A tag grava só um link curto da LitoCode: `https://<dominio>/t/<codigo>?u=<UID>&c=<contador>` (espelhamento de UID e contador da NTAG213, configurado no app NFC Tools; tags travadas depois de gravar).

A rota `/t/<codigo>`:
1. Registra o toque.
2. Confere se o UID bate com o cadastrado para a tag.
3. Rejeita contador menor ou igual ao último já visto (link salvo/reaberto).
4. Redireciona para a página do estabelecimento com a mesa.

### 3. Fidelidade
- Carimbo com **aprovação do garçom** (ver CARIMBO.md): o chaveiro dele abre `/c/<slug>/<codigo>`, que só cria um pedido. O garçom o apresenta depois que a conta for paga e aprova no celular.
- Máximo 1 carimbo por cliente por dia.
- Ao atingir a meta, mostra tela de prêmio para o garçom; o garçom ou o dono confere o código de 4 dígitos, registra o resgate e o cartão zera.

### 4. Cadastro
- Validar WhatsApp brasileiro (DDD + número), salvar com 55.
- Se o número já existe no estabelecimento, reconhecer o cliente (troca de aparelho).
- Lembrar o cliente no aparelho (cookie/token).
- Consentimento de promoções separado e opcional, com data registrada (LGPD). Link para política de privacidade.

### 5. Painel do dono do bar
- Lista de clientes (busca, quem aceitou promoções, nº de visitas, última visita).
- Aniversariantes da semana.
- Toques por mesa e por horário.
- Editar cardápio, links e prêmio.
- Exportar lista.

### 6. Depois (fase 2)
- Disparos de WhatsApp pela API oficial do WhatsApp Business (Meta), com modelos aprovados, só para quem consentiu: aniversário, promoções.
- Confirmação do número por código no WhatsApp.
- Chamar garçom / pedir a conta pelo painel.

## Cuidados
- Nunca gravar o destino final na tag: sempre o link curto da LitoCode.
- Travar as tags após gravar.
- Sempre QR code junto da tag.
- Wi-Fi: mostrar senha com botão copiar (iPhone não conecta via NFC).
