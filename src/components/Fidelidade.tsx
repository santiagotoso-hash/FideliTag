type Props = { carimbos: number; meta: number; premio: string; codigo?: string | null; novo?: boolean };

/** Cartão de carimbos. Com o cartão completo, mostra o código que o garçom confere. */
export default function Fidelidade({ carimbos, meta, premio, codigo, novo }: Props) {
  const completo = carimbos >= meta;
  const faltam = meta - carimbos;
  return (
    <>
      <p style={{ margin: "0 0 8px" }}>
        {completo ? "Cartão completo!" : `${faltam === 1 ? "Falta 1 visita" : `Faltam ${faltam} visitas`} para ganhar ${premio}.`}
      </p>
      {completo && (
        <div className="prize">
          Mostre esta tela ao garçom e ganhe {premio}.{codigo && <span className="codigo">{codigo}</span>}
        </div>
      )}
      <div className="stamps">
        {Array.from({ length: meta }, (_, i) => (
          <span key={i} className={i < carimbos ? (novo && i === carimbos - 1 ? "st ok novo" : "st ok") : "st"}>
            {i < carimbos ? "✓" : i === meta - 1 ? "★" : ""}
          </span>
        ))}
      </div>
    </>
  );
}
