import { Button, Table, Text } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useNavigate } from "react-router";
import { useCreateTab, useTabs } from "../../api/tabs";
import { EmptyState } from "../../components/EmptyState";
import { Page } from "../../components/Page";
import { QueryState } from "../../components/QueryState";
import { notifyError } from "../../components/notify";
import { formatDateTime } from "../../lib/format";
import { TUNING_PRESETS } from "../../lib/music/tunings";
import { newDocument } from "../../lib/tab/model";
import { tuningLabel } from "../../lib/music/tunings";

const DEFAULT_BPM = 80;

export function TabsPage() {
  const tabs = useTabs();
  const createTab = useCreateTab();
  const navigate = useNavigate();

  const create = () =>
    createTab.mutate(
      {
        title: "Sem título",
        tuning: TUNING_PRESETS[0].notes,
        tuningName: TUNING_PRESETS[0].id,
        bpm: DEFAULT_BPM,
        content: newDocument(),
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
        <Button leftSection={<IconPlus size={16} />} loading={createTab.isPending} onClick={create}>
          Nova tablatura
        </Button>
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
                <Button leftSection={<IconPlus size={16} />} onClick={create}>
                  Nova tablatura
                </Button>
              }
            />
          ) : (
            <Table highlightOnHover stickyHeader>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Título</Table.Th>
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
                    <Table.Td>{tuningLabel(tab.tuningName, [])}</Table.Td>
                    <Table.Td>{formatDateTime(tab.updatedAt)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )
        }
      </QueryState>
    </Page>
  );
}
