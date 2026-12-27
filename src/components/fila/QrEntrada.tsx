"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** QR code da entrada na tela, para o cliente apontar a câmera direto no aparelho da recepção. */
export default function QrEntrada({ slug }: { slug: string }) {
  const [qr, setQr] = useState<{ link: string; imagem: string } | null>(null);

  useEffect(() => {
    const link = `${window.location.origin}/e/${slug}/fila`;
    QRCode.toDataURL(link, { width: 600, margin: 3, errorCorrectionLevel: "M" }).then(
      (imagem) => setQr({ link, imagem }),
      () => {},
    );
  }, [slug]);

  if (!qr) return null;
  return (
    <figure className="qr-entrada">
      <img src={qr.imagem} alt="QR code para o cliente entrar na fila" />
      <figcaption className="suave">Aponte a câmera do celular para entrar na fila.</figcaption>
    </figure>
  );
}
