export function PorLocal({ locais }: { locais: { nome: string; total: number }[] }) {
  const maior = Math.max(...locais.map((l) => l.total));
  return (
    <>
      {locais.map((l) => (
        <div className="hbar" key={l.nome}>
          <span>{l.nome}</span>
          <span>
            <i style={{ width: `${(l.total / maior) * 100}%` }} />
          </span>
          <span>{l.total}</span>
        </div>
      ))}
    </>
  );
}

// Começa às 6h para a noite (depois da meia-noite) ficar junta.
const ORDEM = Array.from({ length: 24 }, (_, i) => (i + 6) % 24);

export function Horas({ totais }: { totais: number[] }) {
  const maior = Math.max(...totais);
  return (
    <>
      <div className="horas">
        {ORDEM.map((h) => {
          const altura = `${(totais[h] / maior) * 100}%`;
          const texto = `${h}h: ${totais[h]} ${totais[h] === 1 ? "toque" : "toques"}`;
          return (
            <div className="col" key={h} tabIndex={0} aria-label={texto} style={{ ["--h" as string]: altura }}>
              <i style={{ height: altura }} />
              <b aria-hidden="true">{texto}</b>
            </div>
          );
        })}
      </div>
      <div className="eixo" aria-hidden="true">
        {ORDEM.map((h) => (
          <span key={h}>{h % 3 === 0 ? `${h}h` : ""}</span>
        ))}
      </div>
      <details>
        <summary>Ver em tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Hora</th>
              <th className="num">Toques</th>
            </tr>
          </thead>
          <tbody>
            {ORDEM.filter((h) => totais[h]).map((h) => (
              <tr key={h}>
                <td>{h}h</td>
                <td className="num">{totais[h]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
