import { useCallback, useEffect, useRef, useState } from "react";
import { notifyErrorMessage } from "../../components/notify";
import { getGuitarAudio, type AudioInstrument } from "../../lib/audio/engine";
import type { Selection } from "../../lib/tab/editor";
import type { TabDocument } from "../../lib/tab/model";
import { buildSchedule, type PlayStep, type Position } from "../../lib/tab/schedule";
import { log } from "../../log";

export type PlaybackOptions = {
  doc: TabDocument;
  tuning: string[];
  bpm: number;
  // Som a usar: o baixo tem o dele (Etapa 22).
  audioInstrument?: AudioInstrument;
};

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 1;

// O fim do trecho ainda precisa soar um pouco depois do último passo.
const TAIL_SECONDS = 0.2;

export function usePlayback({ doc, tuning, bpm, audioInstrument = "guitar" }: PlaybackOptions) {
  const [playing, setPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState<Position | null>(null);
  const [speed, setSpeed] = useState(MAX_SPEED);
  const [loop, setLoop] = useState(false);

  const frame = useRef<number | null>(null);
  // Guardados em ref para o laço de animação não depender de re-render.
  const latest = useRef({ doc, tuning, bpm, speed, loop });
  latest.current = { doc, tuning, bpm, speed, loop };

  const stop = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    getGuitarAudio().stopAll();
    setPlaying(false);
    setCurrentStep(null);
  }, []);

  const play = useCallback(
    async (range?: { from?: Position; to?: Position }) => {
      const audio = getGuitarAudio();
      try {
        await audio.ensureLoaded(audioInstrument);
      } catch (error) {
        log.error("audio.load_failed", { message: error instanceof Error ? error.message : String(error) });
        notifyErrorMessage("Não foi possível carregar o som");
        return;
      }

      const start = () => {
        const { doc, tuning, bpm, speed } = latest.current;
        const schedule = buildSchedule(doc, tuning, bpm, speed, range?.from, range?.to);
        if (schedule.steps.length === 0) return null;

        audio.stopAll();
        audio.play(schedule.events);
        log.debug("tab.play", { steps: schedule.steps.length, bpm, speed });
        return { schedule, startedAt: audio.now() };
      };

      let current = start();
      if (!current) return;
      setPlaying(true);

      const tick = () => {
        if (!current) return;
        const elapsed = audio.now() - current.startedAt;
        const step = lastStepUntil(current.schedule.steps, elapsed);
        setCurrentStep(step ? { stave: step.stave, column: step.column } : null);

        if (elapsed >= current.schedule.duration + TAIL_SECONDS) {
          if (latest.current.loop) {
            current = start();
            if (current) {
              frame.current = requestAnimationFrame(tick);
              return;
            }
          }
          stop();
          return;
        }
        frame.current = requestAnimationFrame(tick);
      };

      frame.current = requestAnimationFrame(tick);
    },
    [stop],
  );

  // Ao sair da página, o som não pode continuar tocando.
  useEffect(() => stop, [stop]);

  return { playing, currentStep, speed, setSpeed, loop, setLoop, play, stop };
}

// Trecho da seleção (ou nada, quando não há seleção).
export function selectionRange(selection: Selection | null): { from: Position; to: Position } | undefined {
  if (!selection) return undefined;
  const from = Math.min(selection.from, selection.to);
  const to = Math.max(selection.from, selection.to);
  return { from: { stave: selection.stave, column: from }, to: { stave: selection.stave, column: to } };
}

function lastStepUntil(steps: PlayStep[], elapsed: number): PlayStep | null {
  let found: PlayStep | null = null;
  for (const step of steps) {
    if (step.time > elapsed) break;
    found = step;
  }
  return found;
}
