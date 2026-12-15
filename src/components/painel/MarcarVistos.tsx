"use client";

import { useEffect } from "react";
import { marcarAvisosVistos } from "@/app/painel/actions";

/** Ao abrir a lista de avisos, marca todos como vistos. */
export default function MarcarVistos() {
  useEffect(() => {
    void marcarAvisosVistos();
  }, []);
  return null;
}
