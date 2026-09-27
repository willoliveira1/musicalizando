import {
  ActionIcon,
  Button,
  Code,
  Group,
  Modal,
  NumberInput,
  Select,
  Slider,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { useDebouncedCallback, useDisclosure } from "@mantine/hooks";
import {
  IconArrowLeft,
  IconCopy,
  IconDownload,
  IconFileImport,
  IconFileText,
  IconPlayerPlay,
  IconPlayerStop,
  IconTrash,
} from "@tabler/icons-react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useDeleteTab, useTab, useUpdateTab, type Tab, type TabInput } from "../../api/tabs";
import { Page } from "../../components/Page";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import { formatDateTime } from "../../lib/format";
import {
  CUSTOM_TUNING_ID,
  INSTRUMENTS,
  defaultTuning,
  isValidTuningNote,
  presetsFor,
  stringCountOf,
  tuningLabel,
  tuningPreset,
  type Instrument,
} from "../../lib/music/tunings";
import { saveTextFile } from "../../api/desktop-save";
import { selectedColumns } from "../../lib/tab/editor";
import { exportFileName } from "../../lib/tab/export";
import { historyReduce, initialHistory, type HistoryAction } from "../../lib/tab/history";
import { losesNotes, resizeDocument, type Stave } from "../../lib/tab/model";
import { layoutStave, staveLines } from "../../lib/tab/render";
import { renderTabText } from "../../lib/tab/render";
import { log } from "../../log";
import { ImportTabModal } from "./ImportTabModal";
import { MAX_SPEED, MIN_SPEED, selectionRange, usePlayback } from "./usePlayback";
import { TabEditor } from "./TabEditor";

const SAVE_DELAY = 1000;

export function TabEditorPage() {
  const { id } = useParams();
  const tabId = Number(id);
  const query = useTab(tabId);

  return (
    <QueryState query={query}>{(tab) => <Editor key={tab.id} tab={tab} />}</QueryState>
  );
}

type SaveState = { status: "idle" | "saving" | "saved" | "error"; at?: string };

function Editor({ tab }: { tab: Tab }) {
  const navigate = useNavigate();
  const updateTab = useUpdateTab();
  const deleteTab = useDeleteTab();

  const [title, setTitle] = useState(tab.title);
  const [instrument, setInstrument] = useState<Instrument>(tab.instrument);
  const [tuning, setTuning] = useState(tab.tuning);
  const [tuningName, setTuningName] = useState(tab.tuningName);
  const [bpm, setBpm] = useState(tab.bpm);
  const [history, rawDispatch] = useReducer(
    (current: ReturnType<typeof initialHistory>, action: HistoryAction) => historyReduce(current, action, tuning),
    tab.content,
    initialHistory,
  );
  const state = history.present;

  // Copiar e recortar também levam o texto para a área de transferência do
  // Windows (melhor esforço: se o navegador recusar, o interno continua valendo).
  const dispatch = (action: HistoryAction) => {
    if (action.type === "copy" || action.type === "cut") {
      const columns = selectedColumns(state);
      if (columns.length > 0) {
        const lines = staveLines(layoutStave({ columns }, tuning, 0)).join("\n");
        navigator.clipboard?.writeText(lines).catch(() => {});
      }
    }
    rawDispatch(action);
  };
  const playback = usePlayback({
    doc: state.doc,
    tuning,
    bpm,
    // O baixo tem som próprio; ukulele soa bem com o do violão (Etapa 22).
    audioInstrument: instrument === "bass" ? "bass" : "guitar",
  });
  const selected = selectionRange(state.selection);

  // Com um trecho selecionado, tocar toca só ele.
  const playFrom = (from?: { stave: number; column: number }) =>
    void playback.play(selected ?? (from ? { from } : undefined));

  const togglePlay = () => (playback.playing ? playback.stop() : playFrom(state.cursor));

  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [textOpen, text] = useDisclosure(false);
  const [importOpen, importModal] = useDisclosure(false);
  // Trocar para um instrumento com menos cordas apaga as notas das cordas que
  // somem: perguntar antes (Etapa 22).
  const [trocaDeInstrumento, setTrocaDeInstrumento] = useState<{
    instrumento: Instrument;
    aplicar: () => void;
  } | null>(null);
  const [deleteOpen, remove] = useDisclosure(false);

  const doc = state.doc;
  const input: TabInput = { title, instrument, tuning, tuningName, bpm, content: doc };
  const latest = useRef(input);
  latest.current = input;

  const persist = useCallback(() => {
    setSave({ status: "saving" });
    updateTab.mutate(
      { id: tab.id, input: latest.current },
      {
        onSuccess: (saved) => setSave({ status: "saved", at: saved.updatedAt }),
        onError: (error) => {
          log.warn("tab.save_failed", { id: tab.id, message: error instanceof Error ? error.message : String(error) });
          setSave({ status: "error" });
        },
      },
    );
  }, [tab.id, updateTab]);

  // Salva 1 s depois da última mudança, e na hora ao sair da página.
  const scheduleSave = useDebouncedCallback(persist, { delay: SAVE_DELAY, flushOnUnmount: true });
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    scheduleSave();
  }, [title, instrument, tuning, tuningName, bpm, doc, scheduleSave]);

  const changeInstrument = (novo: Instrument) => {
    if (novo === instrument) return;
    const cordas = stringCountOf(novo);
    const trocar = () => {
      setInstrument(novo);
      const preset = defaultTuning(novo);
      setTuningName(preset.id);
      setTuning(preset.notes);
      if (cordas !== tuning.length) {
        dispatch({ type: "replaceDoc", doc: resizeDocument(state.doc, cordas) });
      }
    };

    if (cordas < tuning.length && losesNotes(state.doc, cordas)) {
      setTrocaDeInstrumento({ instrumento: novo, aplicar: trocar });
      return;
    }
    trocar();
  };

  const changeTuning = (id: string) => {
    setTuningName(id);
    const preset = tuningPreset(id);
    if (preset) {
      setTuning(preset.notes);
    }
  };

  const tabText = () =>
    renderTabText(doc, tuning, { title: title || "Sem título", tuningLabel: tuningLabel(tuningName, tuning), bpm });

  function exportTxt() {
    saveTextFile(exportFileName(title), tabText()).then(
      (path) => {
        if (path) notifySuccess("Salvo em " + path);
      },
      (error: unknown) => notifyError(error),
    );
  }

  // As tablaturas importadas entram no fim do documento, num passo só.
  function importStaves(staves: Stave[]) {
    dispatch({ type: "appendStaves", staves });
    importModal.close();
    notifySuccess("Tablatura importada");
  }

  const customNote = (index: number, note: string) =>
    setTuning((prev) => prev.map((value, i) => (i === index ? note : value)));

  return (
    <Page
      title={title || "Sem título"}
      actions={
        <Group gap="xs" wrap="nowrap">
          <SaveIndicator save={save} onRetry={persist} />
          <Button variant="default" leftSection={<IconFileText size={16} />} onClick={text.open}>
            Ver texto
          </Button>
          <Button variant="default" leftSection={<IconDownload size={16} />} onClick={exportTxt}>
            Exportar .txt
          </Button>
          <Button variant="default" leftSection={<IconFileImport size={16} />} onClick={importModal.open}>
            Importar ASCII
          </Button>
          <Tooltip label="Excluir tablatura">
            <ActionIcon variant="light" color="red" aria-label="Excluir tablatura" onClick={remove.open}>
              <IconTrash size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      }
      toolbar={
        <Stack gap="sm">
          <Group gap="sm" align="flex-end" wrap="wrap">
            <Button
              variant="subtle"
              size="compact-sm"
              leftSection={<IconArrowLeft size={14} />}
              onClick={() => navigate("/tabs")}
            >
              Tablaturas
            </Button>
            <TextInput
              aria-label="Título da tablatura"
              value={title}
              onChange={(e) => setTitle(e.currentTarget.value)}
              w={260}
            />
            <Select
              aria-label="Instrumento"
              w={170}
              data={INSTRUMENTS.map((i) => ({ value: i.id, label: i.name }))}
              value={instrument}
              onChange={(value) => value && changeInstrument(value as Instrument)}
              allowDeselect={false}
            />
            <Select
              aria-label="Afinação"
              w={260}
              data={[
                ...presetsFor(instrument).map((p) => ({ value: p.id, label: p.name })),
                { value: CUSTOM_TUNING_ID, label: "Personalizada…" },
              ]}
              value={tuningName}
              onChange={(value) => value && changeTuning(value)}
              allowDeselect={false}
            />
            <NumberInput
              aria-label="BPM"
              w={100}
              min={20}
              max={300}
              allowDecimal={false}
              clampBehavior="blur"
              value={bpm}
              onChange={(value) => typeof value === "number" && setBpm(value)}
            />
          </Group>

          {tuningName === CUSTOM_TUNING_ID && (
            <Group gap={6}>
              {tuning.map((note, i) => (
                <TextInput
                  key={i}
                  aria-label={`Nota da ${6 - i}ª corda`}
                  w={70}
                  size="xs"
                  value={note}
                  error={!isValidTuningNote(note)}
                  onChange={(e) => customNote(i, e.currentTarget.value)}
                />
              ))}
            </Group>
          )}

          <Group gap="sm" align="center" wrap="wrap">
            <Button
              leftSection={<IconPlayerPlay size={16} />}
              onClick={() => playFrom()}
              disabled={playback.playing}
            >
              Tocar
            </Button>
            <Button variant="default" onClick={() => playFrom(state.cursor)} disabled={playback.playing}>
              Tocar do cursor
            </Button>
            <Button
              variant="default"
              leftSection={<IconPlayerStop size={16} />}
              onClick={playback.stop}
              disabled={!playback.playing}
            >
              Parar
            </Button>
            <Switch
              label="Repetir seleção"
              disabled={!selected}
              checked={playback.loop}
              onChange={(e) => playback.setLoop(e.currentTarget.checked)}
            />
            <Stack gap={2} w={220}>
              <Text size="xs" c="dimmed">
                Velocidade: {bpm} BPM × {Math.round(playback.speed * 100)}% = {Math.round(bpm * playback.speed)}
              </Text>
              <Slider
                aria-label="Velocidade"
                thumbLabel="Velocidade"
                min={MIN_SPEED * 100}
                max={MAX_SPEED * 100}
                step={5}
                value={Math.round(playback.speed * 100)}
                onChange={(value) => playback.setSpeed(value / 100)}
                label={(value) => value + "%"}
              />
            </Stack>
          </Group>

          <Text size="xs" c="dimmed">
            Ctrl+Enter toca do cursor · Ctrl+Z desfaz · Ctrl+C/X/V copiam, recortam e colam · Shift+setas selecionam ·
            Setas movem · 0–9 escrevem a casa · h p b r v / \ aplicam técnicas · Espaço pausa · Backspace apaga ·
            Delete remove a coluna · Enter começa outro stave
          </Text>
        </Stack>
      }
      scrollLabel="Tablatura"
    >
      <TabEditor
        doc={doc}
        cursor={state.cursor}
        selection={state.selection}
        playingStep={playback.currentStep}
        tuning={tuning}
        onAction={dispatch}
        onTogglePlay={togglePlay}
      />

      <ImportTabModal opened={importOpen} onClose={importModal.close} onConfirm={(staves) => importStaves(staves)} />

      <Modal
        opened={trocaDeInstrumento !== null}
        onClose={() => setTrocaDeInstrumento(null)}
        title="Trocar de instrumento"
      >
        <Stack>
          <Text size="sm">
            {INSTRUMENTS.find((i) => i.id === trocaDeInstrumento?.instrumento)?.name} tem menos cordas que o
            instrumento atual. As notas que estão nas cordas que somem serão perdidas.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setTrocaDeInstrumento(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              onClick={() => {
                trocaDeInstrumento?.aplicar();
                setTrocaDeInstrumento(null);
              }}
            >
              Trocar e perder as notas
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={textOpen} onClose={text.close} title="Texto da tablatura" size="xl">
        <Stack>
          <Code block style={{ whiteSpace: "pre", overflowX: "auto" }}>
            {tabText()}
          </Code>
          <Group justify="flex-end">
            <Button
              leftSection={<IconCopy size={16} />}
              onClick={() => {
                navigator.clipboard.writeText(tabText()).then(
                  () => notifySuccess("Texto copiado"),
                  () => notifyError(new Error("Não foi possível copiar")),
                );
              }}
            >
              Copiar
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={deleteOpen} onClose={remove.close} title="Excluir tablatura">
        <Stack>
          <Text size="sm">Excluir “{title || "Sem título"}”? Essa ação não pode ser desfeita.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={remove.close}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={deleteTab.isPending}
              onClick={() =>
                deleteTab.mutate(tab.id, {
                  onSuccess: () => {
                    notifySuccess("Tablatura excluída");
                    navigate("/tabs");
                  },
                  onError: notifyError,
                })
              }
            >
              Excluir
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Page>
  );
}

function SaveIndicator({ save, onRetry }: { save: SaveState; onRetry: () => void }) {
  if (save.status === "saving") {
    return (
      <Text size="sm" c="dimmed">
        Salvando…
      </Text>
    );
  }
  if (save.status === "saved") {
    return (
      <Text size="sm" c="dimmed">
        Salvo às {formatDateTime(save.at ?? "").slice(-5)}
      </Text>
    );
  }
  if (save.status === "error") {
    return (
      <Group gap={6}>
        <Text size="sm" c="red">
          Erro ao salvar
        </Text>
        <Button size="compact-xs" variant="light" color="red" onClick={onRetry}>
          Tentar de novo
        </Button>
      </Group>
    );
  }
  return null;
}
