import { Card, Stack, Text } from "@mantine/core";
import type { Chord, ChordShape } from "../../api/chords";
import { analyzeShape } from "../../lib/chords/analyze";
import { displayChordName, type Spelling } from "../../lib/chords/spelling";
import { ChordDiagram } from "./ChordDiagram";

export type ViewMode = "diagram" | "combined";

type ChordShapeCardProps = {
  chord: Chord;
  shape: ChordShape;
  position: number; // 1, 2, 3...
  mode: ViewMode;
  spelling: Spelling;
};

// Um shape do acorde: só o diagrama, ou o diagrama com as notas e os
// intervalos sob as cordas (visão combinada).
export function ChordShapeCard({ chord, shape, position, mode, spelling }: ChordShapeCardProps) {
  const name = displayChordName(chord.name, spelling);
  const analysis = mode === "combined" ? analyzeShape(shape.frets, chord.root, chord.suffix, spelling) : null;

  return (
    <Card withBorder padding="sm">
      <Stack align="center" gap={6}>
        <ChordDiagram
          frets={shape.frets}
          fingers={shape.fingers}
          barres={shape.barres}
          size="md"
          showFingers
          title={name}
          bottomRows={
            analysis
              ? [
                  analysis.strings.map((s) => s?.note ?? ""),
                  analysis.strings.map((s) => s?.interval ?? ""),
                ]
              : undefined
          }
          highlightRoot={analysis ? analysis.strings.map((s) => s?.interval === "1") : undefined}
        />
        {analysis && (
          <Text size="sm" ta="center">
            Notas: {analysis.chordNotes.join(" · ")}
          </Text>
        )}
        <Text size="sm" c="dimmed">
          Posição {position}
        </Text>
      </Stack>
    </Card>
  );
}
