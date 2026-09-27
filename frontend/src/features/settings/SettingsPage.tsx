import { useState } from "react";
import { Alert, Button, Card, Group, Modal, Stack, Table, Text, Title } from "@mantine/core";
import { IconAlertTriangle, IconFolder } from "@tabler/icons-react";
import {
  type BackupFile,
  type BackupStatus,
  restartApp,
  useBackupFiles,
  useBackupStatus,
  useChooseBackupDir,
  useRestoreBackup,
  useRunBackup,
} from "../../api/backup";
import { Page } from "../../components/Page";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import { formatDateTime, formatKB } from "../../lib/format";
import { AboutCard } from "./AboutCard";
import { SidebarCard } from "./SidebarCard";
import { SiteSettingsCard } from "./SiteSettingsCard";
import { TabLimitsCard } from "./TabLimitsCard";

export function SettingsPage() {
  return (
    <Page title="Configurações" scrollLabel="Configurações">
      <Stack>
        <SidebarCard />
        <SiteSettingsCard />
        <TabLimitsCard />
        <BackupCard />
        <AboutCard />
      </Stack>
    </Page>
  );
}

function BackupCard() {
  const statusQuery = useBackupStatus();
  const filesQuery = useBackupFiles();

  return (
    <Card withBorder>
      <Stack>
        <Title order={3}>Backup</Title>
        <QueryState query={statusQuery}>{(status) => <BackupStatusSection status={status} />}</QueryState>
        <QueryState query={filesQuery}>
          {(filesData) => <RestoreSection files={filesData.items} />}
        </QueryState>
      </Stack>
    </Card>
  );
}

function BackupStatusSection({ status }: { status: BackupStatus }) {
  const chooseDir = useChooseBackupDir();
  const runBackup = useRunBackup();

  return (
    <Stack gap="sm">
      {status.dir === "" && (
        <Alert color="yellow" icon={<IconAlertTriangle size={18} />}>
          Backup não configurado — seus dados existem só neste PC.
        </Alert>
      )}

      <Group justify="space-between" align="flex-end" wrap="wrap">
        <Stack gap={4}>
          <Text size="sm" fw={500}>
            Pasta de backup
          </Text>
          <Text size="sm" c={status.dir ? undefined : "dimmed"}>
            {status.dir || "Nenhuma pasta escolhida"}
          </Text>
          <Text size="xs" c="dimmed">
            Sugestão: uma pasta dentro do Google Drive, por exemplo{" "}
            <code>G:\Meu Drive\agrega-musicas\backups</code>.
          </Text>
        </Stack>
        <Button
          variant="light"
          leftSection={<IconFolder size={16} />}
          loading={chooseDir.isPending}
          onClick={() => chooseDir.mutate()}
        >
          Escolher pasta…
        </Button>
      </Group>

      <Text size="sm">
        Último backup:{" "}
        {status.lastFile ? `${formatDateTime(status.lastAt)} · ${status.lastFile}` : "Nenhum backup ainda"}
      </Text>

      {status.lastError && <Alert color="red">{status.lastError}</Alert>}

      <Group>
        <Button
          loading={runBackup.isPending}
          onClick={() =>
            runBackup.mutate(undefined, {
              onSuccess: () => notifySuccess("Backup criado"),
            })
          }
        >
          Fazer backup agora
        </Button>
      </Group>

      <Text size="xs" c="dimmed">
        Backups automáticos a cada 30 minutos quando houver alterações e ao fechar o app. São mantidos os 10 mais
        recentes.
      </Text>
    </Stack>
  );
}

function RestoreSection({ files }: { files: BackupFile[] }) {
  const [target, setTarget] = useState<BackupFile | null>(null);
  const [prepared, setPrepared] = useState(false);
  const restore = useRestoreBackup();

  function handleConfirm() {
    if (!target) return;
    restore.mutate(target.name, {
      onSuccess: () => setPrepared(true),
      onError: (error) => notifyError(error),
    });
  }

  function closeConfirm() {
    setTarget(null);
  }

  return (
    <Stack gap="sm">
      <Title order={4}>Restaurar</Title>

      {files.length === 0 ? (
        <Text size="sm" c="dimmed">
          Nenhum backup disponível para restaurar.
        </Text>
      ) : (
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Data</Table.Th>
              <Table.Th>Tamanho</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {files.map((file) => (
              <Table.Tr key={file.name}>
                <Table.Td>{formatDateTime(file.createdAt)}</Table.Td>
                <Table.Td>{formatKB(file.sizeBytes)}</Table.Td>
                <Table.Td>
                  <Button size="xs" variant="light" onClick={() => setTarget(file)}>
                    Restaurar
                  </Button>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}

      <Modal opened={target !== null && !prepared} onClose={closeConfirm} title="Restaurar backup">
        <Stack>
          <Text size="sm">
            Os dados atuais serão substituídos pelo backup de {target && formatDateTime(target.createdAt)}. Uma
            cópia de segurança do estado atual será salva no computador. Continuar?
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={closeConfirm}>
              Cancelar
            </Button>
            <Button color="red" loading={restore.isPending} onClick={handleConfirm}>
              Restaurar
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={prepared} onClose={() => setPrepared(false)} title="Backup preparado">
        <Stack>
          <Text size="sm">Backup preparado. O aplicativo precisa reiniciar.</Text>
          <Group justify="flex-end">
            <Button onClick={() => restartApp()}>Reiniciar agora</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
