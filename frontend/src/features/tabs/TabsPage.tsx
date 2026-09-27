import { Button, Group, Menu, Table, Text } from "@mantine/core";
import { IconFileImport, IconPlus } from "@tabler/icons-react";
import { useDisclosure } from "@mantine/hooks";
import { useNavigate } from "react-router";
import { useCreateTab, useTabs } from "../../api/tabs";
import { EmptyState } from "../../components/EmptyState";
import { Page } from "../../components/Page";
import { QueryState } from "../../components/QueryState";
import { notifyError } from "../../components/notify";
import { formatDateTime } from "../../lib/format";
import { CUSTOM_TUNING_ID, INSTRUMENTS, defaultTuning, type Instrument } from "../../lib/music/tunings";
import { newDocument, type Stave } from "../../lib/tab/model";
import { ImportTabModal } from "./ImportTabModal";
import { tuningLabel } from "../../lib/music/tunings";

const DEFAULT_BPM = 80;

export function TabsPage() {
  const tabs = useTabs();
  const createTab = useCreateTab();
  const navigate = useNavigate();

  const [importOpen, importModal] = useDisclosure(false);

  const create = (
    title = "Sem título",
    staves?: Stave[],
    tuning?: string[] | null,
    instrument: Instrument = "guitar",
  ) =>
    createTab.mutate(
      {
        title,
        instrument,
        tuning: tuning ?? defaultTuning(instrument).notes,
        tuningName: tuning ? CUSTOM_TUNING_ID : defaultTuning(instrument).id,
        bpm: DEFAULT_BPM,
        content: staves ? { ...newDocument(), staves } : newDocument(),
      },
      {
        onSuccess: (tab) => navigate(`/tabs/${tab.id}`),
        onError: notifyError,
      },
    );

  return (
    <Page
      title="Tablaturas"
      actions={
        <Group gap="xs" wrap="nowrap">
          <Button variant="default" leftSection={<IconFileImport size={16} />} onClick={importModal.open}>
            Importar ASCII
          </Button>
          <Menu position="bottom-end">
            <Menu.Target>
              <Button leftSection={<IconPlus size={16} />} loading={createTab.isPending}>
                Nova tablatura
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              {INSTRUMENTS.map((instrumento) => (
                <Menu.Item
                  key={instrumento.id}
                  onClick={() => create("Sem título", undefined, null, instrumento.id)}
                >
                  {instrumento.name}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        </Group>
      }
      scrollLabel="Lista de tablaturas"
    >
      <QueryState query={tabs}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              title="Nenhuma tablatura ainda"
              description="Crie uma tablatura e digite direto pelo teclado."
              action={
                <Button leftSection={<IconPlus size={16} />} onClick={() => create()}>
                  Nova tablatura
                </Button>
              }
            />
          ) : (
            <Table highlightOnHover stickyHeader>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Título</Table.Th>
                  <Table.Th>Instrumento</Table.Th>
                  <Table.Th>Afinação</Table.Th>
                  <Table.Th>Atualizada em</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {items.map((tab) => (
                  <Table.Tr
                    key={tab.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(`/tabs/${tab.id}`)}
                  >
                    <Table.Td>
                      <Text fw={500}>{tab.title}</Text>
                    </Table.Td>
                    <Table.Td>{INSTRUMENTS.find((i) => i.id === tab.instrument)?.name ?? tab.instrument}</Table.Td>
                    <Table.Td>{tuningLabel(tab.tuningName, [])}</Table.Td>
                    <Table.Td>{formatDateTime(tab.updatedAt)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )
        }
      </QueryState>

      <ImportTabModal
        opened={importOpen}
        onClose={importModal.close}
        loading={createTab.isPending}
        onConfirm={(staves, tuning) => {
          importModal.close();
          create("Tablatura importada", staves, tuning);
        }}
      />
    </Page>
  );
}
