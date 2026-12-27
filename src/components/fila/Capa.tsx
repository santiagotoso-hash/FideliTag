/** Foto e logomarca do restaurante (as mesmas da página dele), no topo das telas da fila. */
export default function Capa({ foto, logo, nome }: { foto: string | null; logo: string | null; nome: string }) {
  if (!foto) return logo ? <img className="logo" src={logo} alt={nome} /> : null;
  return (
    <div className="capa-fila">
      <img className="fundo" src={foto} alt="" />
      {logo && <img className="logo" src={logo} alt={nome} />}
    </div>
  );
}
