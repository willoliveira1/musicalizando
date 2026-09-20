import {
  Autocomplete,
  Card,
  Chip,
  Group,
  ScrollArea,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useChord, useChordMeta, useChordSearch, type Chord } from "../../api/chords";
import { useChordSpelling, useUpdateChordSpelling } from "../../api/settings";
import { EmptyState } from "../../components/EmptyState";
import { Page } from "../../components/Page";
import { displayChordName, displayNote, type Spelling } from "../../lib/chords/spelling";
import { QueryState } from "../../components/QueryState";
import { ChordDiagram } from "./ChordDiagram";

const DEFAULT_ROOT = "C";
const DEFAULT_SUFFIX = "major";

// Atalhos de tipo; os demais ficam no Select com todos os sufixos.
const SHORTCUTS = [
  { suffix: "major", label: "maior" },
  { suffix: "minor", label: "menor" },
  { suffix: "7", label: "7" },
  { suffix: "m7", label: "m7" },
  { suffix: "maj7", label: "maj7" },
  { suffix: "sus2", label: "sus2" },
  { suffix: "sus4", label: "sus4" },
  { suffix: "dim", label: "dim" },
  { suffix: "aug", label: "aug" },
  { suffix: "add9", label: "add9" },
];

// A escolha fica na URL (?root=&suffix=): voltar/avançar funcionam e ela
// continua ao trocar de página.
export function ChordsPage() {
  const [params, setParams] = useSearchParams();
  const root = params.get("root") ?? DEFAULT_ROOT;
  const suffix = params.get("suffix") ?? DEFAULT_SUFFIX;
  const select = (next: { root: string; suffix: string }) => setParams(next);

  const meta = useChordMeta();
  const chord = useChord(root, suffix);
  // Só exibição: os dados continuam com sustenido, e a busca aceita as duas grafias.
  const spellingQuery = useChordSpelling();
  const spelling: Spelling = spellingQuery.data?.spelling ?? "sharp";
  const updateSpelling = useUpdateChordSpelling();
  const show = (name: string) => displayChordName(name, spelling);

  return (
    <Page
      title="Acordes"
      actions={<ChordSearch spelling={spelling} onSelect={(c) => select({ root: c.root, suffix: c.suffix })} />}
      toolbar={
        <QueryState query={meta}>
          {(m) => (
            <Stack gap="sm">
              <Group gap="sm" wrap="nowrap">
                <ScrollArea type="never">
                  <SegmentedControl
                    aria-label="Tônica"
                    data={m.roots.map((r) => ({ value: r, label: displayNote(r, spelling) }))}
                    value={root}
                    onChange={(value) => select({ root: value, suffix })}
                  />
                </ScrollArea>
                <SegmentedControl
                  aria-label="Grafia"
                  data={[
                    { value: "sharp", label: "♯" },
                    { value: "flat", label: "♭" },
                  ]}
                  value={spelling}
                  onChange={(value) => updateSpelling.mutate(value as Spelling)}
                />
              </Group>
              <Group gap="xs" align="center">
                <Chip.Group multiple={false} value={suffix} onChange={(value) => select({ root, suffix: value })}>
                  {SHORTCUTS.map((s) => (
                    <Chip key={s.suffix} value={s.suffix} size="sm">
                      {s.label}
                    </Chip>
                  ))}
                </Chip.Group>
                <Select
                  aria-label="Tipo do acorde"
                  placeholder="Outros tipos"
                  searchable
                  w={150}
                  size="xs"
                  data={m.suffixes.map((s) => ({ value: s.suffix, label: show(s.label) }))}
                  value={suffix}
                  onChange={(value) => value && select({ root, suffix: value })}
                  allowDeselect={false}
                  nothingFoundMessage="Nenhum tipo encontrado"
                />
              </Group>
              <Title order={3} fz={36} lh={1.1}>
                {chord.data ? show(chord.data.name) : " "}
              </Title>
            </Stack>
          )}
        </QueryState>
      }
      scrollLabel="Diagramas do acorde"
    >
      <QueryState query={chord}>
        {(c) =>
          c && c.shapes && c.shapes.length > 0 ? (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4, lg: 5 }}>
              {c.shapes.map((shape, i) => (
                <Card key={shape.id} withBorder padding="sm">
                  <Stack align="center" gap={6}>
                    <ChordDiagram
                      frets={shape.frets}
                      fingers={shape.fingers}
                      barres={shape.barres}
                      size="md"
                      showFingers
                      title={show(c.name)}
                    />
                    <Text size="sm" c="dimmed">
                      Posição {i + 1}
                    </Text>
                  </Stack>
                </Card>
              ))}
            </SimpleGrid>
          ) : (
            <EmptyState title="Acorde não encontrado" description="Escolha outra tônica ou outro tipo." />
          )
        }
      </QueryState>
    </Page>
  );
}

// Busca pelo nome, com equivalência enarmônica feita no backend ("Db7" → C#7).
function ChordSearch({ spelling, onSelect }: { spelling: Spelling; onSelect: (chord: Chord) => void }) {
  const [text, setText] = useState("");
  const [debounced] = useDebouncedValue(text, 250);
  const results = useChordSearch(debounced);
  const items = results.data ?? [];

  return (
    <Autocomplete
      aria-label="Buscar acorde"
      placeholder="Buscar acorde (ex.: C#m7)"
      leftSection={<IconSearch size={16} />}
      w={240}
      value={text}
      onChange={setText}
      data={items.map((c) => displayChordName(c.name, spelling))}
      // O backend já filtrou (com enarmonia); o filtro do Mantine esconderia "C#7" ao digitar "Db7".
      filter={({ options }) => options}
      onOptionSubmit={(name) => {
        const found = items.find((c) => displayChordName(c.name, spelling) === name);
        if (found) {
          onSelect(found);
          setText("");
        }
      }}
    />
  );
}
