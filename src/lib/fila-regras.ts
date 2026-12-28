// Cartilha de cada casa, por endereço. A imagem fica em public/regras-fila; o texto é o que o leitor de tela fala.
export const REGRAS_FILA: Record<string, { imagem: string; texto: string }> = {
  "7-pizzas": {
    imagem: "/regras-fila/7-pizzas.jpg",
    texto:
      "Cartilha de boas práticas no nosso espaço. 1: disponibilizamos exatamente a quantidade de lugares informada no cadastro. " +
      "2: não é possível guardar mesa para outra família. 3: chamamos de acordo com a quantidade de lugares disponíveis por mesa. " +
      "4: mesas grandes costumam demorar mais. 5: número máximo de 8 pessoas por mesa. 6: cheguem todos juntos para sentar. " +
      "7: criança e bebê também contam na quantidade de lugares. 8: lembre-se que temos outros clientes prioridade que já estão na fila também. " +
      "Obrigado por colaborar!",
  },
};
