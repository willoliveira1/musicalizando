import type { AudioInstrument, GuitarAudio, NoteEvent } from "./engine";

declare global {
  interface Window {
    __agregaAudioEvents?: NoteEvent[];
    // Qual som foi pedido: violão ou baixo (Etapa 22).
    __agregaAudioInstrument?: AudioInstrument;
    // Os testes ligam isto para simular o som que não carrega.
    __agregaAudioFail?: boolean;
  }
}

// Áudio de mentira para os testes de interface: não toca nada, só guarda o que
// seria tocado. Só entra no modo "e2e" do Vite (ver engine.ts).
export function createFakeGuitarAudio(): GuitarAudio {
  return {
    ensureLoaded: (instrument = "guitar") => {
      window.__agregaAudioInstrument = instrument;
      return window.__agregaAudioFail ? Promise.reject(new Error("falha simulada")) : Promise.resolve();
    },
    play(events: NoteEvent[]) {
      window.__agregaAudioEvents = events;
    },
    stopAll() {},
    now: () => performance.now() / 1000,
  };
}
