// Som de alerta no navegador. O áudio só toca depois de um toque na tela; o contexto é reaproveitado
// entre as telas, então o toque em "Entrar na fila" já vale para a página ao vivo.
let ctx: AudioContext | null = null;

/** Chamar dentro de um toque do usuário. */
export function liberarSom(): void {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    // O Safari só libera depois de tocar algo (mesmo mudo) dentro do toque.
    const fonte = ctx.createBufferSource();
    fonte.buffer = ctx.createBuffer(1, 1, 22050);
    fonte.connect(ctx.destination);
    fonte.start();
  } catch {}
}

export const somLiberado = () => ctx?.state === "running";

/** Dois bipes e vibração. Onde não houver suporte, não faz nada. */
export function alertar(): void {
  try {
    navigator.vibrate?.([300, 150, 300]);
  } catch {}
  const audio = ctx;
  if (!audio || audio.state !== "running") return;
  [0, 0.25].forEach((atraso) => {
    const nota = audio.createOscillator();
    const volume = audio.createGain();
    nota.frequency.value = 880;
    volume.gain.setValueAtTime(0.3, audio.currentTime + atraso);
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + atraso + 0.2);
    nota.connect(volume).connect(audio.destination);
    nota.start(audio.currentTime + atraso);
    nota.stop(audio.currentTime + atraso + 0.2);
  });
}
