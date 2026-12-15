import { sairDoPainel } from "../actions";

export default function SemAcesso() {
  return (
    <form className="entrada caixa" action={sairDoPainel}>
      <h1>Sem acesso</h1>
      <p>Este login não está ligado a nenhum estabelecimento. Fale com a LitoCode.</p>
      <button className="acao">Sair</button>
    </form>
  );
}
