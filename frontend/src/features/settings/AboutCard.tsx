import { Anchor, Button, Card, Code, Group, Stack, Text, Title } from "@mantine/core";
import { IconFolderOpen } from "@tabler/icons-react";
import { useHealth } from "../../api/health";
import { openDataDir } from "../../api/desktop";
import { QueryState } from "../../components/QueryState";
import { notifyError } from "../../components/notify";

// Créditos dos dados e bibliotecas usados no app.
const CREDITS = [
  { name: "chords-db", detail: "dicionário de acordes (MIT)", url: "https://github.com/tombatossals/chords-db" },
  {
    name: "FluidR3_GM",
    detail: "som do violão (CC BY 3.0, via gleitz/midi-js-soundfonts)",
    url: "https://github.com/gleitz/midi-js-soundfonts",
  },
  { name: "Wails", detail: "janela do aplicativo (MIT)", url: "https://wails.io" },
  { name: "Mantine", detail: "componentes da interface (MIT)", url: "https://mantine.dev" },
];

export function AboutCard() {
  const health = useHealth();

  return (
    <Card withBorder>
      <Stack>
        <Title order={3}>Sobre</Title>

        <QueryState query={health}>
          {(data) => (
            <Stack gap="sm">
              <Text size="sm">Agrega Músicas, versão {data.version}</Text>

              <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
                <Stack gap={4} style={{ minWidth: 0 }}>
                  <Text size="sm" fw={500}>
                    Pasta de dados
                  </Text>
                  <Code>{data.dataDir}</Code>
                  <Text size="xs" c="dimmed">
                    Banco, logs e arquivos temporários ficam aqui.
                  </Text>
                </Stack>
                <Button
                  variant="light"
                  leftSection={<IconFolderOpen size={16} />}
                  onClick={() => openDataDir().catch(notifyError)}
                >
                  Abrir pasta
                </Button>
              </Group>
            </Stack>
          )}
        </QueryState>

        <Stack gap={4}>
          <Text size="sm" fw={500}>
            Créditos
          </Text>
          {CREDITS.map((credit) => (
            <Text key={credit.name} size="xs" c="dimmed">
              <Anchor href={credit.url} size="xs" onClick={(e) => e.preventDefault()}>
                {credit.name}
              </Anchor>{" "}
              — {credit.detail}
            </Text>
          ))}
        </Stack>
      </Stack>
    </Card>
  );
}
