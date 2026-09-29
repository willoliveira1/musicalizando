import { useState } from "react";
import { ActionIcon, Button, Group, Modal, SegmentedControl, Stack, Table, Text, TextInput, UnstyledButton } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconChevronDown, IconChevronUp, IconEdit, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { useDeleteSong, useSongs, useSongStatuses, type Song, type SongFilters, type SongStatus } from "../../api/songs";
import { ariaSort, nextSongSort, type SongSort, type SongSortColumn } from "../../lib/songs/sorting";
import { EmptyState } from "../../components/EmptyState";
import { Page } from "../../components/Page";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { SongFormModal } from "./SongFormModal";
import { SongLinkButton } from "./SongLinkButton";
import { onSongRowClick } from "./rowClick";
import { fallbackStatusOrder } from "./labels";
import { useSongSort } from "./useSongSort";
import { SongGenreMenu } from "./SongGenreMenu";
import { SongStatusMenu } from "./SongStatusMenu";

// O filtro fala no plural ("Aprendidas"); o selo da música, no singular.
const filterLabels: Record<SongStatus, string> = {
  none: "Sem status",
  want_to_learn: "Quero aprender",
  learning: "Aprendendo",
  learned: "Aprendidas",
};

// Colunas que ordenam, na ordem em que aparecem na tabela.
const sortableColumns: { column: SongSortColumn; label: string }[] = [
  { column: "title", label: "Música" },
  { column: "artist", label: "Artista" },
  { column: "status", label: "Status" },
  { column: "genre", label: "Estilo" },
];

export function SongsPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebouncedValue(search, 300);
  const [status, setStatus] = useState<SongStatus | "">("");
  // A ordenação sobrevive a sair da tela e vale também na gaveta (Etapa 24).
  const [sort, setSort] = useSongSort();
  const statuses = useSongStatuses().data?.items ?? fallbackStatusOrder;
  const statusFilterOptions = [
    { label: "Todas", value: "" },
    ...statuses.map((status) => ({ label: filterLabels[status] ?? status, value: status })),
  ];
  const [formTarget, setFormTarget] = useState<Song | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Song | null>(null);

  const filters: SongFilters = { q: debouncedSearch, status, sort };
  const songsQuery = useSongs(filters);
  const deleteSong = useDeleteSong();

  return (
    <>
      <Page
        title="Repertório"
        scrollLabel="Lista de músicas"
        actions={
          <Button leftSection={<IconPlus size={16} />} onClick={() => setFormTarget("new")}>
            Nova música
          </Button>
        }
        toolbar={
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
              aria-label="Filtrar por status"
              value={status}
              onChange={(value) => setStatus(value as SongStatus | "")}
              data={statusFilterOptions}
            />
          </Group>
        }
      >
        <QueryState query={songsQuery}>
          {(data) => (
            <SongsTable
              songs={data.items}
              hasFilters={debouncedSearch !== "" || status !== ""}
              sort={sort}
              onSort={(column) => setSort(nextSongSort(sort, column))}
              onCreateFirst={() => setFormTarget("new")}
              onEdit={(song) => setFormTarget(song)}
              onDelete={(song) => setDeleteTarget(song)}
            />
          )}
        </QueryState>
      </Page>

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
  sort,
  onSort,
  onCreateFirst,
  onEdit,
  onDelete,
}: {
  songs: Song[];
  hasFilters: boolean;
  sort: SongSort;
  onSort: (column: SongSortColumn) => void;
  onCreateFirst: () => void;
  onEdit: (song: Song) => void;
  onDelete: (song: Song) => void;
}) {
  const { openLink } = useWorkspace();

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
    <Table highlightOnHover stickyHeader>
      <Table.Thead>
        <Table.Tr>
          {sortableColumns.map(({ column, label }) => (
            <Table.Th key={column} aria-sort={ariaSort(sort, column)}>
              <UnstyledButton onClick={() => onSort(column)} style={{ cursor: "pointer" }}>
                <Group gap={4} wrap="nowrap">
                  <Text size="sm" fw={700}>
                    {label}
                  </Text>
                  {sort.column === column &&
                    (sort.dir === "asc" ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />)}
                </Group>
              </UnstyledButton>
            </Table.Th>
          ))}
          <Table.Th>Links</Table.Th>
          <Table.Th />
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {songs.map((song) => (
          // A linha inteira abre a música; os controles dentro dela continuam
          // com a função deles (quem decide é onSongRowClick).
          <Table.Tr
            key={song.id}
            style={{ cursor: "pointer" }}
            onClick={(event) => onSongRowClick(event, () => song.links[0] && openLink(song, song.links[0]))}
          >
            <Table.Td style={{ whiteSpace: "nowrap" }}>
              <Text
                component="button"
                type="button"
                fw={500}
                title={song.title}
                onClick={() => song.links[0] && openLink(song, song.links[0])}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}
              >
                {song.title}
              </Text>
            </Table.Td>
            <Table.Td style={{ whiteSpace: "nowrap" }}>{song.artist}</Table.Td>
            <Table.Td>
              <SongStatusMenu song={song} />
            </Table.Td>
            <Table.Td>
              <SongGenreMenu song={song} />
            </Table.Td>
            <Table.Td>
              <Group gap={6} wrap="nowrap">
                {song.links.map((link) => (
                  <SongLinkButton key={link.id} song={song} link={link} compact />
                ))}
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

