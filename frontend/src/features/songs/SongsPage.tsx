import { useState } from "react";
import { ActionIcon, Badge, Button, Group, Modal, Select, SegmentedControl, Stack, Table, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconEdit, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { openUrl } from "../../api/desktop";
import { useDeleteSong, useSongs, type Song, type SongFilters, type SongStatus } from "../../api/songs";
import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/PageHeader";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import { SongFormModal } from "./SongFormModal";
import { providerLabels, statusLabels } from "./labels";

const statusFilterOptions = [
  { label: "Todas", value: "" },
  { label: "Quero aprender", value: "want_to_learn" },
  { label: "Aprendendo", value: "learning" },
  { label: "Aprendidas", value: "learned" },
];

const sortOptions = [
  { value: "artist", label: "Artista" },
  { value: "title", label: "Nome" },
  { value: "recent", label: "Recentes" },
];

export function SongsPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebouncedValue(search, 300);
  const [status, setStatus] = useState<SongStatus | "">("");
  const [sort, setSort] = useState<SongFilters["sort"]>("artist");
  const [formTarget, setFormTarget] = useState<Song | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Song | null>(null);

  const filters: SongFilters = { q: debouncedSearch, status, sort };
  const songsQuery = useSongs(filters);
  const deleteSong = useDeleteSong();

  return (
    <>
      <PageHeader
        title="Repertório"
        actions={
          <Button leftSection={<IconPlus size={16} />} onClick={() => setFormTarget("new")}>
            Nova música
          </Button>
        }
      />

      <Stack gap="md">
        <Group justify="space-between" wrap="wrap">
          <TextInput
            placeholder="Buscar música ou artista"
            aria-label="Buscar"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            style={{ minWidth: 220 }}
          />
          <SegmentedControl
            value={status}
            onChange={(value) => setStatus(value as SongStatus | "")}
            data={statusFilterOptions}
          />
          <Select
            aria-label="Ordenar por"
            data={sortOptions}
            value={sort}
            onChange={(value) => setSort((value as SongFilters["sort"]) ?? "artist")}
            allowDeselect={false}
            w={160}
          />
        </Group>

        <QueryState query={songsQuery}>
          {(data) => (
            <SongsTable
              songs={data.items}
              hasFilters={debouncedSearch !== "" || status !== ""}
              onCreateFirst={() => setFormTarget("new")}
              onEdit={(song) => setFormTarget(song)}
              onDelete={(song) => setDeleteTarget(song)}
            />
          )}
        </QueryState>
      </Stack>

      <SongFormModal
        opened={formTarget !== null}
        song={formTarget === "new" || formTarget === null ? null : formTarget}
        onClose={() => setFormTarget(null)}
      />

      <Modal opened={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Excluir música">
        <Stack>
          <Text size="sm">
            Excluir “{deleteTarget?.title} — {deleteTarget?.artist}”?
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={deleteSong.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                deleteSong.mutate(deleteTarget.id, {
                  onSuccess: () => {
                    notifySuccess("Música excluída");
                    setDeleteTarget(null);
                  },
                  onError: (error) => notifyError(error),
                });
              }}
            >
              Excluir
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

function SongsTable({
  songs,
  hasFilters,
  onCreateFirst,
  onEdit,
  onDelete,
}: {
  songs: Song[];
  hasFilters: boolean;
  onCreateFirst: () => void;
  onEdit: (song: Song) => void;
  onDelete: (song: Song) => void;
}) {
  if (songs.length === 0) {
    if (hasFilters) {
      return <EmptyState title="Nenhuma música encontrada" />;
    }
    return (
      <EmptyState
        title="Nenhuma música ainda"
        action={
          <Button leftSection={<IconPlus size={16} />} onClick={onCreateFirst}>
            Cadastrar a primeira
          </Button>
        }
      />
    );
  }

  return (
    <Table highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Música</Table.Th>
          <Table.Th>Artista</Table.Th>
          <Table.Th>Status</Table.Th>
          <Table.Th>Links</Table.Th>
          <Table.Th />
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {songs.map((song) => (
          <Table.Tr key={song.id}>
            <Table.Td>
              <Text
                component="button"
                type="button"
                fw={500}
                onClick={() => song.links[0] && openUrl(song.links[0].url)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}
              >
                {song.title}
              </Text>
            </Table.Td>
            <Table.Td>{song.artist}</Table.Td>
            <Table.Td>
              <Badge color={statusLabels[song.status].color}>{statusLabels[song.status].text}</Badge>
            </Table.Td>
            <Table.Td>
              <Group gap="xs">
                {song.links.map((link) => {
                  const { text, icon: Icon } = providerLabels[link.provider];
                  return (
                    <Button
                      key={link.id}
                      size="compact-xs"
                      variant="light"
                      leftSection={<Icon size={14} />}
                      onClick={() => openUrl(link.url)}
                    >
                      {text}
                    </Button>
                  );
                })}
              </Group>
            </Table.Td>
            <Table.Td>
              <Group gap="xs" justify="flex-end">
                <ActionIcon variant="light" aria-label="Editar" onClick={() => onEdit(song)}>
                  <IconEdit size={16} />
                </ActionIcon>
                <ActionIcon variant="light" color="red" aria-label="Excluir" onClick={() => onDelete(song)}>
                  <IconTrash size={16} />
                </ActionIcon>
              </Group>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
