"use client";

import { useEffect } from "react";

/** Mantém a tela acesa enquanto `ligado`. Sem suporte (ou sem HTTPS), não faz nada. */
export function useTelaAcesa(ligado: boolean): void {
  useEffect(() => {
    if (!ligado) return;
    let trava: WakeLockSentinel | undefined;
    let fim = false;
    const pedir = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const nova = await navigator.wakeLock?.request("screen");
        if (fim) await nova?.release();
        else trava = nova;
      } catch {}
    };
    pedir();
    // O navegador solta a trava quando a página sai da tela.
    document.addEventListener("visibilitychange", pedir);
    return () => {
      fim = true;
      document.removeEventListener("visibilitychange", pedir);
      trava?.release().catch(() => {});
    };
  }, [ligado]);
}
