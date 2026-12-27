# Tarefa: adicionar o módulo "Fila Digital" ao FideliTag

Você está trabalhando dentro do projeto FideliTag, que já existe e está em uso. Adicione um módulo de fila de espera para restaurantes, vendido como adicional pago.

## 0. Antes de escrever código

1. Analise o projeto: framework, banco de dados, autenticação, papéis de usuário, cadastro de clientes, estilos e componentes.
2. Mostre-me um resumo curto com:
   - o que vai reaproveitar
   - as tabelas e rotas novas
   - o que precisa mudar no código existente
   - dúvidas ou conflitos com este documento
3. **Espere minha aprovação antes de implementar.**

Regras gerais:

- Use a mesma stack, os mesmos padrões e o mesmo visual do projeto. Não troque bibliotecas nem refaça o que já funciona.
- Não altere o comportamento da fidelidade, do cardápio nem das tags atuais.
- Alterações no banco só por migração, sem apagar nem renomear dados existentes.
- Os nomes de tabelas e campos abaixo são sugestões. Adapte-os ao padrão do projeto.
- Interface em português do Brasil, pensada primeiro para celular.

## 1. Como funciona

1. O cliente chega, lê o QR Code ou a tag NFC da entrada e abre a página da fila.
2. Preenche nome, WhatsApp e quantidade de pessoas, e entra na fila.
3. Acompanha a posição numa página ao vivo.
4. O funcionário chama. O cliente é avisado e tem 5 minutos para chegar.
5. Se o prazo acabar, o sistema **só avisa o funcionário**. Quem decide é ele. Nunca derrube a posição automaticamente.

## 2. Módulo adicional

- Cada restaurante tem o módulo Fila ligado ou desligado. O padrão é desligado.
- Só o administrador da plataforma liga ou desliga.
- Com o módulo desligado, as telas não aparecem e o servidor recusa as operações da fila. Não basta esconder o botão.

Configurações por restaurante:

| Configuração | Padrão |
|---|---|
| Prazo para chegar | 5 min |
| Tempo extra | 3 min |
| Ausências até sugerir remoção | 2 |
| Máximo de pessoas por grupo | 20 |
| Exigir código do dia para entrar | desligado |
| Canais de aviso ativos | app e WhatsApp manual |

## 3. Dados

**Cliente:** reutilize o cadastro atual do FideliTag (nome + WhatsApp). Se o número já existir naquele restaurante, vincule ao mesmo cliente, sem duplicar. Não mostre na página pública nenhum dado já cadastrado desse número.

**Entrada na fila (`fila_entradas`)**

- restaurante, cliente, nome informado, quantidade de pessoas
- token público aleatório e impossível de adivinhar, usado no link do cliente
- status e chave de ordenação
- número de ausências
- origem: QR/tag ou cadastro manual
- horários: entrada e encerramento

**Chamada (`fila_chamadas`)**, uma linha para cada vez que o grupo é chamado

- entrada, funcionário que chamou, horário da chamada, prazo final
- tempo extra usado (sim/não)
- horário em que o aviso foi visto
- horário em que o cliente tocou em "Estou indo"
- resultado: chegou, não veio, desistiu, removido

**Avisos (`fila_avisos`)**: chamada, canal, status, horário e erro, se houver.

Grave todos os horários desde o início. Os relatórios virão depois.

## 4. Status

- `aguardando` → `chamado`, `desistiu`, `removido`
- `chamado` → `sentado`, `aguardando` (não veio), `desistiu`, `removido`
- `sentado`, `desistiu` e `removido` são finais

O servidor valida cada transição. Dois funcionários tocando ao mesmo tempo não podem gerar chamada dupla nem ordem errada: use transação ou bloqueio equivalente.

## 5. Regras da fila

- **Ordem:** por chegada. A posição é calculada, não gravada como número fixo.
- **Número repetido:** se o WhatsApp já tem uma entrada ativa naquele restaurante, não crie outra. Informe que já está na fila e oriente a usar o link original ou falar com a recepção. Não entregue o link de acesso a quem apenas digitou o número.
- **Prazo:** calculado com o horário do servidor. O relógio do celular serve só para exibição.
- **"Estou indo":** informa o funcionário, mas não para o relógio.
- **"+3 min":** só uma vez por chamada.
- **"Não veio":**
  - soma 1 ausência e o grupo volta para `aguardando`
  - ele cai 1 posição, ou seja, fica logo depois do próximo grupo que está aguardando
  - se não houver mais ninguém aguardando, continua em primeiro
  - o cliente vê: "Você não chegou a tempo e agora é o Nº da fila"
- **Limite de ausências:** ao atingi-lo, o painel sugere remover. O funcionário confirma ou mantém.
- **Tamanho da mesa:** o funcionário pode informar quantos lugares vagaram. O sistema destaca o primeiro grupo que cabe, e o funcionário decide quem chamar.
- **Chamadas simultâneas:** uma chamada pendente não impede chamar outros grupos.
- **Desfazer:** ofereça "Desfazer" por alguns segundos em Chegou, Não veio e Remover.
- **Abrir e fechar a fila:** o funcionário controla. Fechada, não aceita entradas novas, mas quem já está continua.

## 6. Telas

### Cliente: entrar na fila

- Nome e logo do restaurante, quantos grupos estão esperando
- Nome, WhatsApp (com máscara e validação brasileira) e quantidade de pessoas com botões − e +
- Código do dia, se estiver ativo
- Aviso curto de que os dados serão usados para gerir a fila
- Caixa **separada, opcional e desmarcada**: "Quero receber promoções deste restaurante". Grave o consentimento com data e hora
- Botão "Entrar na fila"

### Cliente: página ao vivo

- Posição em destaque, tamanho do grupo e tempo de espera até agora
- Link para o cardápio, se existir
- Botão "Sair da fila", com confirmação
- Aviso: "Mantenha esta página aberta para ser avisado"
- Recarregar ou reabrir o link recupera o estado
- Se a conexão cair, mostre isso e reconecte sozinho

Ao ser chamado:

- Tela inteira com "Sua mesa está pronta!" e contagem regressiva
- Botões "Estou indo" e "Desistir"
- Se o prazo acabar: "Seu tempo acabou. Fale com a recepção", sem dizer que perdeu a posição

### Funcionário: painel

- Funciona bem em celular e tablet, com botões grandes
- Lista em ordem com nome, pessoas, espera e ausências
- Chamados no topo, com contagem regressiva e indicação "Visto", "Sem sinal" ou "Está vindo"
- Aguardando: **Chamar** e **Remover**
- Chamado: **Chegou**, **+3 min**, **Não veio**, **Enviar WhatsApp** e **Remover**
- Prazo vencido: cartão vermelho e som de alerta
- Cadastro manual para quem está sem celular. O WhatsApp é opcional nesse caso
- Campo "Mesa para quantas pessoas?" e controle de abrir ou fechar a fila

### Dono: configurações

- Configurações da seção 2, código do dia e QR Code da fila para imprimir
- O mesmo link do QR Code deve poder ser gravado na tag NFC

## 7. Avisos ao cliente

Crie um ponto único, por exemplo `avisarCliente(chamada)`, que envia pelos canais ativos do restaurante. A falha de um canal não pode impedir a chamada nem os outros canais.

**Canal 1: app (agora)**

- Atualização ao vivo, usando o que a stack já oferece. Se não houver tempo real, consulte o servidor a cada poucos segundos
- Som, vibração e tela piscando, com efeito suave que respeite `prefers-reduced-motion`
- Libere o áudio no toque de "Entrar na fila". Ao reabrir a página, mostre um botão "Ativar som" se o áudio estiver bloqueado
- Use Screen Wake Lock para manter a tela acesa, quando houver suporte
- Vibração e Wake Lock não existem em todos os navegadores. Falhe em silêncio
- **"Visto"** só quando a página recebeu a chamada e estava visível (`document.visibilityState`)
- **"Sem sinal"** se não houver confirmação em cerca de 15 segundos

**Canal 2: WhatsApp manual (agora)**

- O botão abre `https://wa.me/<número com 55>?text=<mensagem codificada>` e o funcionário toca em enviar
- Registre como "aberto", não como "enviado", porque o sistema não tem como confirmar

**Canal 3: WhatsApp API oficial (depois)**

- Deixe só a interface e a configuração, desativadas. Não implemente o envio nem crie credenciais

**Canal 4: push (depois)**

- Não implemente agora

Mensagem:

> Oi, {nome}! Sua mesa para {pessoas} no {restaurante} está pronta. Você tem {minutos} minutos para chegar à recepção. Está vindo ou quer desistir? Responda aqui: {link}

Em {minutos}, use o tempo que resta no momento do envio.

## 8. Segurança e privacidade

- O link do cliente só mostra e altera a própria entrada. Nunca exponha nome ou telefone de outras pessoas, nem nas respostas da API
- O funcionário só acessa a fila do próprio restaurante, com verificação no servidor
- Limite de tentativas no formulário público
- Valide todos os dados no servidor
- Não coloque nome nem telefone em URLs do sistema ou em logs

## 9. Ordem de construção

Pare ao fim de cada etapa, diga o que mudou e como testar, e espere meu ok.

1. Banco de dados, módulo liga/desliga e regras no servidor, com testes
2. Formulário e página ao vivo do cliente
3. Painel do funcionário
4. Aviso pelo app, prazo, "+3 min" e "Não veio"
5. WhatsApp manual e configurações do dono
6. Revisão completa

**Fora desta versão:** API do WhatsApp, push, relatórios, estimativa de espera, reservas e mapa de mesas.

## 10. Testes de aceitação

- [ ] Com o módulo desligado, as telas somem e o servidor recusa as operações
- [ ] Cliente já cadastrado na fidelidade entra na fila sem ser duplicado
- [ ] O mesmo WhatsApp não entra duas vezes na fila ativa
- [ ] Fila A, B, C: A é chamado e não vem. A ordem passa a B, A, C
- [ ] Só A na fila: não vem, continua em primeiro com 1 ausência
- [ ] Na 2ª ausência, o painel sugere remover, mas não remove sozinho
- [ ] O prazo vence e nada muda até o funcionário decidir
- [ ] "+3 min" não pode ser usado duas vezes na mesma chamada
- [ ] Dois funcionários chamam o mesmo grupo ao mesmo tempo: só uma chamada é criada
- [ ] Com a página do cliente fechada, o painel mostra "Sem sinal"
- [ ] O cliente recarrega a página durante a chamada e vê o tempo correto
- [ ] Um restaurante não acessa a fila de outro
- [ ] Fidelidade, cardápio e tags continuam funcionando como antes
- [ ] Testado em Android (Chrome) e iPhone (Safari)
