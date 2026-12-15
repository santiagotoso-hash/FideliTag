/** Link do WhatsApp com o texto pronto. Sempre diz como parar de receber. */
export function linkDaPromocao(whatsapp: string, nome: string, mensagem: string, endereco: string): string {
  const texto = `Olá, ${nome.split(" ")[0]}! ${mensagem}\n${endereco}\n\nPara não receber mais, responda SAIR.`;
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(texto)}`;
}
