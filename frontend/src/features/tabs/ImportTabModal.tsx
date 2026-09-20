import { Alert, Button, Code, Group, Modal, Stack, Text, Textarea } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { TUNING_PRESETS } from "../../lib/music/tunings";
import type { Stave } from "../../lib/tab/model";
import { parseAsciiTab } from "../../lib/tab/parse";
import { layoutStave, staveLines } from "../../lib/tab/render";

type ImportTabModalProps = {
  opened: boolean;
  onClose: () => void;
  // Recebe os staves lidos e a afinação reconhecida (null = padrão).
  onConfirm: (staves: Stave[], tuning: string[] | null) => void;
  loading?: boolean;
};

const PREVIEW_WIDTH = 40;

// Cola uma tablatura em texto (de um site, por exemplo) e mostra como ela vai ficar.
export function ImportTabModal({ opened, onClose, onConfirm, loading = false }: ImportTabModalProps) {
  const [text, setText] = useState("");
  const result = useMemo(() => (text.trim() === "" ? null : parseAsciiTab(text)), [text]);
  const tuning = result?.tuning ?? TUNING_PRESETS[0].notes;

  return (
    <Modal opened={opened} onClose={onClose} title="Importar tablatura em texto" size="xl">
      <Stack>
        <Textarea
          aria-label="Tablatura em texto"
          placeholder={"Cole aqui a tablatura, por exemplo:\nE|--3--5--\nB|--------"}
          autosize
          minRows={6}
          maxRows={10}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
        />

        {result?.warnings.map((warning) => (
          <Alert key={warning} color="yellow" icon={<IconAlertTriangle size={16} />}>
            {warning}
          </Alert>
        ))}

        {result && result.staves.length > 0 && (
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              Como vai ficar ({result.staves.length} stave{result.staves.length > 1 ? "s" : ""})
            </Text>
            <Code block style={{ whiteSpace: "pre", overflowX: "auto" }}>
              {result.staves
                .map((stave) => staveLines(layoutStave(stave, tuning, PREVIEW_WIDTH)).join("\n"))
                .join("\n\n")}
            </Code>
          </Stack>
        )}

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!result || result.staves.length === 0}
            loading={loading}
            onClick={() => result && onConfirm(result.staves, result.tuning)}
          >
            Importar
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
