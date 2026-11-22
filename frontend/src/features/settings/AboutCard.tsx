import { Accordion, Button, Card, Code, Group, List, Stack, Text, Title } from "@mantine/core";
import { IconFolderOpen } from "@tabler/icons-react";
import { useChangelog, type Release } from "../../api/changelog";
import { useHealth } from "../../api/health";
import { openDataDir } from "../../api/desktop";
import { QueryState } from "../../components/QueryState";
import { notifyError } from "../../components/notify";

// O que mudou em cada versão, lido do CHANGELOG.md que o app traz embutido.
function Novidades() {
  const health = useHealth();
  const changelog = useChangelog();

  const versoes = changelog.data?.items ?? [];
  if (versoes.length === 0) return null;

  const atual = versoes.find((v) => v.version === health.data?.version);
  const anteriores = versoes.filter((v) => v !== atual);

  return (
    <Stack gap={6}>
      <Text size="sm" fw={500}>
        Novidades
      </Text>

      {atual ? (
        <Mudancas release={atual} />
      ) : (
        <Text size="xs" c="dimmed">
          Esta versão ainda não tem novidades escritas.
        </Text>
      )}

      {anteriores.length > 0 && (
        <Accordion variant="contained" chevronPosition="left">
          <Accordion.Item value="anteriores">
            <Accordion.Control>
              <Text size="sm">Versões anteriores</Text>
            </Accordion.Control>
            <Accordion.Panel>
              <Stack gap="sm">
                {anteriores.map((release) => (
                  <Mudancas key={release.version} release={release} mostrarVersao />
                ))}
              </Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      )}
    </Stack>
  );
}

function Mudancas({ release, mostrarVersao }: { release: Release; mostrarVersao?: boolean }) {
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {mostrarVersao ? `Versão ${release.version} — ${release.date}` : release.date}
      </Text>
      <List size="sm" spacing={2}>
        {release.changes.map((mudanca) => (
          <List.Item key={mudanca}>{mudanca}</List.Item>
        ))}
      </List>
    </Stack>
  );
}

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

        <Novidades />
      </Stack>
    </Card>
  );
}
