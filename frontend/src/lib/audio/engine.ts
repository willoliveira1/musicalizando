import { Soundfont } from "smplr";
import { createFakeGuitarAudio } from "./fakeAudio";
import { log } from "../../log";

export type NoteEvent = {
  midi: number;
  time: number; // segundos a partir de "agora" (0 = já)
  duration: number; // segundos
  velocity?: number; // 0..127 (padrão 100)
};

// Qual som tocar. Violão e ukulele usam o violão aço (o ukulele soa na oitava
// dele, que está dentro da faixa das amostras); o baixo tem som próprio,
// senão as notas graves sairiam de amostras esticadas (Etapa 22).
export type AudioInstrument = "guitar" | "bass";

// Todo o resto do app fala com o áudio só por aqui: trocar de biblioteca
// (ou de instrumento) mexe só neste arquivo.
export interface GuitarAudio {
  // Cria/retoma o AudioContext e carrega o som pedido (pode chamar sempre).
  ensureLoaded(instrument?: AudioInstrument): Promise<void>;
  play(events: NoteEvent[]): void;
  stopAll(): void;
  now(): number;
}

// Os sons ficam dentro do app (funciona sem internet). Ver
// public/soundfonts/CREDITS.md.
const INSTRUMENT_URLS: Record<AudioInstrument, string> = {
  guitar: "/soundfonts/acoustic_guitar_steel-mp3.js",
  bass: "/soundfonts/electric_bass_finger-mp3.js",
};
const DEFAULT_VELOCITY = 100;
const SCHEDULE_AHEAD = 0.05; // folga para o áudio começar junto

type Instrument = ReturnType<typeof Soundfont>;

class SmplrGuitarAudio implements GuitarAudio {
  private context: AudioContext | null = null;
  // Um som carregado por instrumento: quem só toca violão nunca baixa o baixo.
  private instruments = new Map<AudioInstrument, Instrument>();
  private loading = new Map<AudioInstrument, Promise<void>>();
  private current: AudioInstrument = "guitar";

  // Precisa ser chamado dentro do clique: o navegador só deixa o áudio
  // começar depois de um gesto do usuário.
  ensureLoaded(instrument: AudioInstrument = "guitar"): Promise<void> {
    this.current = instrument;
    let loading = this.loading.get(instrument);
    if (!loading) {
      loading = this.load(instrument).catch((error: unknown) => {
        this.loading.delete(instrument); // deixa tentar de novo no próximo clique
        throw error;
      });
      this.loading.set(instrument, loading);
    }
    return loading.then(() => this.resume());
  }

  private async load(name: AudioInstrument): Promise<void> {
    const context = (this.context ??= new AudioContext());
    const url = INSTRUMENT_URLS[name];
    const instrument = Soundfont(context, { instrumentUrl: url });
    await instrument.ready;
    this.instruments.set(name, instrument);
    log.info("audio.loaded", { instrument: url });
  }

  private async resume(): Promise<void> {
    if (this.context?.state === "suspended") {
      await this.context.resume();
    }
  }

  play(events: NoteEvent[]): void {
    const instrument = this.instruments.get(this.current);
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
    for (const instrument of this.instruments.values()) {
      instrument.stop();
    }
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
