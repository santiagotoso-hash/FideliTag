import "../painel/painel.css";

export const metadata = { title: "Admin LitoCode", robots: { index: false, follow: false } };

export default function LayoutAdmin({ children }: { children: React.ReactNode }) {
  return <div className="painel admin">{children}</div>;
}
