import Link from "next/link";
import { notFound } from "next/navigation";
import { buscarEstabelecimento } from "@/lib/dados";

export const metadata = { title: "Política de privacidade" };

// RASCUNHO: revisar com um responsável jurídico antes de usar com clientes reais.
export default async function Privacidade({ params }: { params: Promise<{ slug: string }> }) {
  const estabelecimento = await buscarEstabelecimento((await params).slug);
  if (!estabelecimento) notFound();
  const { nome, slug } = estabelecimento;

  return (
    <main className="texto">
      <h1>Política de privacidade</h1>
      <p>
        <b>{nome}</b> é o responsável pelos seus dados. A LitoCode opera a plataforma em nome da casa.
      </p>
      <h2>O que guardamos</h2>
      <p>
        Nome, WhatsApp, dia e mês do aniversário (se você informar), sua escolha sobre promoções e os
        toques nas tags da casa (data, mesa e tipo de navegador).
      </p>
      <h2>Para que usamos</h2>
      <p>
        Para o cartão fidelidade e para reconhecer você. Promoções e novidades pelo WhatsApp só são
        enviadas com a caixa de consentimento marcada. Ela já vem marcada no cadastro da fidelidade e na entrada da fila: desmarque se não quiser receber.
      </p>
      <h2>Fila de espera</h2>
      <p>
        Se você entrar na fila, guardamos nome, WhatsApp, dia e mês do aniversário, quantidade de pessoas e os horários de entrada e de chamada, para organizar o
        atendimento. Um cookie leva este aparelho de volta à sua posição.
      </p>
      <h2>Cookies</h2>
      <p>Usamos cookies apenas para lembrar seu cadastro neste aparelho e registrar o toque na tag.</p>
      <h2>Seus direitos</h2>
      <p>
        Você pode pedir para ver, corrigir ou apagar seus dados, ou cancelar as promoções, falando com a
        equipe de {nome}.
      </p>
      <p>
        <Link href={`/e/${slug}`}>Voltar</Link>
      </p>
    </main>
  );
}
