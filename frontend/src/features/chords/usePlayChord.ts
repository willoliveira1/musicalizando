import { useState } from "react";
import { notifyErrorMessage } from "../../components/notify";
import { chordEvents, type PlayMode } from "../../lib/audio/chordEvents";
import { getGuitarAudio } from "../../lib/audio/engine";
import { log } from "../../log";

// Toca um shape. O instrumento é carregado no primeiro clique (o navegador só
// libera áudio depois de um gesto do usuário) e vale para os cliques seguintes.
export function usePlayChord() {
  const [loading, setLoading] = useState(false);

  async function play(frets: number[], mode: PlayMode, tuning?: string[]) {
    const audio = getGuitarAudio();
    setLoading(true);
    try {
      await audio.ensureLoaded();
    } catch (error) {
      log.error("audio.load_failed", { message: error instanceof Error ? error.message : String(error) });
      notifyErrorMessage("Não foi possível carregar o som");
      return;
    } finally {
      setLoading(false);
    }

    audio.stopAll();
    audio.play(chordEvents(frets, mode, tuning));
    log.debug("audio.played", { mode, frets: frets.join(",") });
  }

  return { play, loading };
}
