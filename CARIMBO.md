# Tarefa: sistema de carimbo da fidelidade com chaveiro NFC e aprovação do garçom

Leia antes o PROJETO.md. Esta tarefa implementa o carimbo de visitas. Use a stack e o banco que já existem no projeto.

## Contexto importante
As tags que temos são de fabricante Fudan (não NXP): **não têm espelhamento de UID nem contador**. O link gravado no chaveiro é fixo. Por isso a segurança NÃO vem da tag: vem da **aprovação do garçom**. O link sozinho só cria um pedido; o carimbo só existe depois que um garçom logado aprova.

Deixe o código preparado para, no futuro, aceitar também chaveiros NXP com espelhamento (`<UID14hex>x<CONTADOR6hex>` na URL) como validação extra, mas isso NÃO é necessário agora.

## Fluxo do cliente
1. Ao fechar a conta, o garçom oferece o chaveiro dele.
2. O cliente encosta o celular. Abre `https://<dominio>/c/<codigo>` (código curto por garçom, ex. `G01`).
3. Se o cliente não tem cadastro no aparelho, faz o cadastro (nome, WhatsApp, aniversário, consentimento) e continua.
4. Tela "Aguardando o garçom confirmar…" com o nome do cliente em letras grandes (para o garçom conferir) e o cartão atual.
5. Quando o garçom aprova, a tela atualiza sozinha (polling a cada 2 s ou realtime) para "Carimbo registrado!" com animação. Se recusar, "Carimbo não confirmado". Se ninguém responder em 5 min, o pedido expira.
6. Se completou a meta, mostra a tela de prêmio com um código de 4 dígitos para o garçom conferir.

As tags das mesas NÃO dão carimbo; só abrem a página.

## Fluxo do garçom
- Cada garçom tem login no painel pelo celular (PWA simples, tela "Pedidos de carimbo"). Pode ser login por PIN pessoal de 4–6 dígitos, cadastrado pelo dono.
- Ao chegar um pedido no chaveiro dele: aparece no topo, com som/vibração, mostrando nome do cliente, últimos 4 dígitos do WhatsApp, mesa (se souber) e quantos carimbos tem.
- Botões grandes: **Aprovar** e **Recusar**. Um toque.
- O dono também vê e pode aprovar pedidos de qualquer chaveiro.

## Banco de dados (ajustar o que já existe)
- `tags`: `tipo` ('mesa' | 'carimbo'), `codigo` (único), `garcom_id` nullable, `ativo` bool, `uid` nullable (futuro).
- `garcons`: id, estabelecimento_id, nome, pin_hash, ativo.
- `pedidos_carimbo`: id (aleatório 32+ chars), estabelecimento_id, tag_id, cliente_id, status ('pendente' | 'aprovado' | 'recusado' | 'expirado'), criado_em, expira_em (criado + 5 min), decidido_em, decidido_por (garcom_id ou dono).
- `carimbos`: adicionar `pedido_id`, `tag_id`, `aprovado_por`, origem ('chaveiro' | 'pin').
- `estabelecimentos`: `horarios` jsonb (por dia da semana), `fuso` default 'America/Sao_Paulo'.

## Rota GET /c/:codigo
1. Busca a tag. Não existe ou inativa → "Chaveiro desativado".
2. Identifica o cliente pelo cookie/token do aparelho; sem cadastro → mostra cadastro e volta ao passo 3.
3. Regras antes de criar o pedido:
   - Fora do horário (tolerância de 1 h após fechar) → recusa com mensagem.
   - Cliente já tem carimbo aprovado hoje (fuso do estabelecimento) → "Você já carimbou hoje" + cartão.
   - Cliente já tem pedido pendente → reaproveita o mesmo pedido (não duplica).
4. Cria `pedido_carimbo` pendente e redireciona para `/<slug>/carimbo/<pedido_id>`.

## Aprovação
- POST `/api/pedidos/:id/aprovar` e `/recusar`, só para garçom ou dono autenticado do mesmo estabelecimento.
- Em transação: confere status pendente e não expirado, reconfere a regra de 1 por dia, cria o carimbo, marca o pedido.
- Garçom só vê pedidos dos chaveiros dele; o dono vê todos.

## Resgate do prêmio
- No painel: buscar cliente (nome/WhatsApp) ou digitar o código de 4 dígitos → "Resgatar". Registra em `resgates`; o cartão conta só carimbos após o último resgate.

## Painel do dono
- Chaveiros: criar (vincular a um garçom) → mostra o link para gravar na tag e um QR do link. Desativar/reativar.
- Garçons: criar, definir PIN, desativar.
- Relatório: carimbos por dia e por garçom; alerta se um garçom aprovar muito acima da média ou o mesmo cliente tiver pedidos em chaveiros diferentes no mesmo dia.
- Lista de pedidos recusados e expirados.

## Plano B: PIN do dia (celular sem NFC)
- No cartão fidelidade, botão "Meu celular não tem NFC" → o cliente digita o código do chaveiro (impresso nele, ex. G01) → cria o mesmo pedido pendente. A aprovação do garçom continua obrigatória.

## Segurança
- Toda decisão no servidor. O front nunca decide se carimba.
- IDs de pedido aleatórios e criptograficamente seguros.
- Rate limit em /c/:codigo (por aparelho e por IP).
- Sem dados pessoais em URLs.

## Testes que devem passar
1. Cliente cadastrado encosta → pedido pendente aparece para o garçom dono do chaveiro.
2. Garçom aprova → tela do cliente atualiza para carimbo registrado.
3. Garçom recusa → tela mostra não confirmado; sem carimbo.
4. Pedido não respondido expira em 5 min e não pode mais ser aprovado.
5. Segundo carimbo no mesmo dia é bloqueado; no dia seguinte funciona (virada de dia no fuso de São Paulo).
6. Encostar duas vezes seguidas não duplica pedidos.
7. Fora do horário não cria pedido.
8. Cliente sem cadastro cadastra e o pedido é criado em seguida.
9. Garçom de outro estabelecimento ou não logado não consegue aprovar.
10. Ao atingir a meta mostra o prêmio; após resgate o cartão volta a 0.
11. Chaveiro desativado não cria pedido.

Ao terminar, me mostre as migrações, as rotas e um roteiro curto para eu testar com um chaveiro de verdade e dois celulares (cliente e garçom).
