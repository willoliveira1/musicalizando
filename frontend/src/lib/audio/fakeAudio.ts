import type { AudioInstrument, GuitarAudio, NoteEvent } from "./engine";

declare global {
  interface Window {
    __musicalizandoAudioEvents?: NoteEvent[];
    // Qual som foi pedido: violão ou baixo (Etapa 22).
    __musicalizandoAudioInstrument?: AudioInstrument;
    // Os testes ligam isto para simular o som que não carrega.
    __musicalizandoAudioFail?: boolean;
  }
}

// Áudio de mentira para os testes de interface: não toca nada, só guarda o que
// seria tocado. Só entra no modo "e2e" do Vite (ver engine.ts).
export function createFakeGuitarAudio(): GuitarAudio {
  return {
    ensureLoaded: (instrument = "guitar") => {
      window.__musicalizandoAudioInstrument = instrument;
      return window.__musicalizandoAudioFail ? Promise.reject(new Error("falha simulada")) : Promise.resolve();
    },
    play(events: NoteEvent[]) {
      window.__musicalizandoAudioEvents = events;
    },
    stopAll() {},
    now: () => performance.now() / 1000,
  };
}
