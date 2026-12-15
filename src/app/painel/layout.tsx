import "./painel.css";

export const metadata = { title: "Painel Gastronômico" };

export default function LayoutPainel({ children }: { children: React.ReactNode }) {
  return <div className="painel">{children}</div>;
}
