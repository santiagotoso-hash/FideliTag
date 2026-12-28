"use client";

import { useEffect, useRef } from "react";

export type Regras = { imagem: string; texto: string };

/** Cartilha da casa: abre sozinha na primeira vez que o cliente vê a própria vez na fila, e depois pelo link. */
export default function RegrasFila({ token, regras }: { token: string; regras: Regras }) {
  const janela = useRef<HTMLDialogElement>(null);
  const chave = `regras-fila:${token}`;

  useEffect(() => {
    try {
      if (localStorage.getItem(chave)) return;
    } catch {
      // armazenamento bloqueado: mostra mesmo assim
    }
    if (!janela.current?.open) janela.current?.showModal();
  }, [chave]);

  const vista = () => {
    try {
      localStorage.setItem(chave, "1");
    } catch {}
  };

  return (
    <>
      <button className="skip" onClick={() => janela.current?.showModal()}>
        Ver as regras da casa
      </button>
      <dialog ref={janela} className="regras" aria-label="Regras da fila" onClose={vista}>
        <img src={regras.imagem} alt={regras.texto} width={941} height={1672} />
        <form method="dialog">
          <button className="gbtn">Entendi</button>
        </form>
      </dialog>
    </>
  );
}
