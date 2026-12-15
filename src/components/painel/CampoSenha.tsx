"use client";

import { useState, type InputHTMLAttributes } from "react";

/** Campo de senha com o olhinho para mostrar e esconder o que foi digitado. */
export default function CampoSenha(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visivel, setVisivel] = useState(false);
  return (
    <span className="senha">
      <input {...props} type={visivel ? "text" : "password"} />
      <button
        type="button"
        className="olho"
        aria-label={visivel ? "Esconder a senha" : "Mostrar a senha"}
        aria-pressed={visivel}
        onClick={() => setVisivel(!visivel)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {visivel && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  );
}
