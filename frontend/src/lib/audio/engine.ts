import { Soundfont } from "smplr";
import { createFakeGuitarAudio } from "./fakeAudio";
import { log } from "../../log";

export type NoteEvent = {
  midi: number;
  time: number; // segundos a partir de "agora" (0 = já)
  duration: number; // segundos
  velocity?: number; // 0..127 (padrão 100)
};

// Todo o resto do app fala com o áudio só por aqui: trocar de biblioteca
// (ou de instrumento) mexe só neste arquivo.
export interface GuitarAudio {
  ensureLoaded(): Promise<void>; // cria/retoma o AudioContext e carrega o som (pode chamar sempre)
  play(events: NoteEvent[]): void;
  stopAll(): void;
  now(): number;
}

// O som fica dentro do app (funciona sem internet). Ver public/soundfonts/CREDITS.md.
const INSTRUMENT_URL = "/soundfonts/acoustic_guitar_steel-mp3.js";
const DEFAULT_VELOCITY = 100;
const SCHEDULE_AHEAD = 0.05; // folga para o áudio começar junto

type Instrument = ReturnType<typeof Soundfont>;

class SmplrGuitarAudio implements GuitarAudio {
  private context: AudioContext | null = null;
  private instrument: Instrument | null = null;
  private loading: Promise<void> | null = null;

  // Precisa ser chamado dentro do clique: o navegador só deixa o áudio
  // começar depois de um gesto do usuário.
  ensureLoaded(): Promise<void> {
    if (!this.loading) {
      this.loading = this.load().catch((error: unknown) => {
        this.loading = null; // deixa tentar de novo no próximo clique
        throw error;
      });
    }
    return this.loading.then(() => this.resume());
  }

  private async load(): Promise<void> {
    const context = new AudioContext();
    const instrument = Soundfont(context, { instrumentUrl: INSTRUMENT_URL });
    await instrument.ready;
    this.context = context;
    this.instrument = instrument;
    log.info("audio.loaded", { instrument: INSTRUMENT_URL });
  }

  private async resume(): Promise<void> {
    if (this.context?.state === "suspended") {
      await this.context.resume();
    }
  }

  play(events: NoteEvent[]): void {
    const instrument = this.instrument;
    if (!instrument) return;
    const start = this.now() + SCHEDULE_AHEAD;
    for (const event of events) {
      instrument.start({
        note: event.midi,
        time: start + event.time,
        duration: event.duration,
        velocity: event.velocity ?? DEFAULT_VELOCITY,
      });
    }
  }

  stopAll(): void {
    this.instrument?.stop();
  }

  now(): number {
    return this.context?.currentTime ?? 0;
  }
}

let instance: GuitarAudio | null = null;

export function getGuitarAudio(): GuitarAudio {
  // Nos testes de interface o Vite roda em modo "e2e": áudio de mentira, que
  // só registra o que seria tocado. Em produção esta condição é falsa e o
  // código do falso nem entra no build.
  if (import.meta.env.MODE === "e2e") {
    instance ??= createFakeGuitarAudio();
    return instance;
  }
  instance ??= new SmplrGuitarAudio();
  return instance;
}
