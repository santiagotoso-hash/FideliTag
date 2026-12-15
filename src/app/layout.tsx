import type { Metadata, Viewport } from "next";
import { Archivo_Black, Inter } from "next/font/google";
import "./globals.css";

// next/font hospeda as fontes junto do site (o celular não chama o Google).
const titulo = Archivo_Black({ weight: "400", subsets: ["latin"], variable: "--titulo" });
const corpo = Inter({ subsets: ["latin"], variable: "--corpo" });

export const metadata: Metadata = { title: "Painel Gastronômico", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${corpo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
