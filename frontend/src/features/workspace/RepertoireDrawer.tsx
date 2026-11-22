import { ActionIcon, Box, Button, Group, Paper, ScrollArea, Stack, Text, TextInput, Tooltip, Transition } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconList, IconMusic, IconPlus, IconSearch, IconUser, IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { useSongs, type Song } from "../../api/songs";
import { EmptyState } from "../../components/EmptyState";
import { QueryState } from "../../components/QueryState";
import { onSongRowClick } from "../songs/rowClick";
import { SongFormModal } from "../songs/SongFormModal";
import { useSongSort } from "../songs/useSongSort";
import { SongLinkButton } from "../songs/SongLinkButton";
import { statusLabels } from "../songs/labels";
import { useWorkspace } from "./WorkspaceProvider";

// Tela 4: lista compacta do Repertório por cima do site. Painel próprio (e não
// o Drawer do Mantine) para não cobrir a sidebar nem escurecer a tela.
export function RepertoireDrawer() {
  const { drawerOpen, onSiteView } = useWorkspace();

  return (
    <Transition mounted={drawerOpen && onSiteView} transition="slide-right" duration={150}>
      {(styles) => (
        <Paper
          component="aside"
          aria-label="Repertório"
          radius={0}
          shadow="xl"
          bg="dark.8"
          style={{
            ...styles,
            position: "absolute",
            top: 0,
            left: 0,
            bottom: 0,
            width: 320,
            zIndex: 2,
            display: "flex",
            flexDirection: "column",
            borderRight: "1px solid var(--mantine-color-dark-4)",
          }}
        >
          <DrawerContent />
        </Paper>
      )}
    </Transition>
  );
}

function DrawerContent() {
  const { closeDrawer, openFullList } = useWorkspace();
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebouncedValue(search, 300);
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  // A gaveta segue a ordenação escolhida na lista completa (Etapa 24) e o
  // botão do cabeçalho alterna entre música e artista — a escolha vale para
  // as duas listas.
  const [sort, setSort] = useSongSort();
  const byArtist = sort.column === "artist";
  const sortLabel = byArtist ? "Ordenar por música" : "Ordenar por artista";
  const songsQuery = useSongs({ q: debouncedSearch, status: "", sort });

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  return (
    <>
      <Stack gap="xs" p="sm" style={{ borderBottom: "1px solid var(--mantine-color-dark-6)" }}>
        <Group justify="space-between">
          <Text fw={700}>Repertório</Text>
          <Group gap={6}>
            <Tooltip label={sortLabel}>
              <ActionIcon
                variant="subtle"
                color="gray"
                aria-label={sortLabel}
                onClick={() => setSort({ column: byArtist ? "title" : "artist", dir: "asc" })}
              >
                {byArtist ? <IconMusic size={16} /> : <IconUser size={16} />}
              </ActionIcon>
            </Tooltip>
            <ActionIcon aria-label="Nova música" onClick={() => setCreating(true)}>
              <IconPlus size={16} />
            </ActionIcon>
            <ActionIcon variant="subtle" color="gray" aria-label="Fechar lista" onClick={closeDrawer}>
              <IconX size={16} />
            </ActionIcon>
          </Group>
        </Group>
        <TextInput
          ref={searchRef}
          placeholder="Buscar música ou artista"
          aria-label="Buscar na lista"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
        <Button variant="default" size="xs" fullWidth leftSection={<IconList size={15} />} onClick={openFullList}>
          Abrir lista completa
        </Button>
      </Stack>

      <ScrollArea
        type="auto"
        offsetScrollbars="present"
        style={{ flex: 1, minHeight: 0 }}
        viewportProps={{ role: "region", "aria-label": "Músicas da gaveta" }}
      >
        <Box p={8}>
          <QueryState query={songsQuery}>
            {(data) => (
              <DrawerList songs={data.items} searching={debouncedSearch !== ""} onCreateFirst={() => setCreating(true)} />
            )}
          </QueryState>
        </Box>
      </ScrollArea>

      <SongFormModal opened={creating} song={null} onClose={() => setCreating(false)} />
    </>
  );
}

function DrawerList({
  songs,
  searching,
  onCreateFirst,
}: {
  songs: Song[];
  searching: boolean;
  onCreateFirst: () => void;
}) {
  const { activeUrl, openLink } = useWorkspace();

  if (songs.length === 0) {
    if (searching) {
      return <EmptyState title="Nenhuma música encontrada" />;
    }
    return (
      <EmptyState
        title="Nenhuma música ainda"
        action={
          <Button size="xs" leftSection={<IconPlus size={14} />} onClick={onCreateFirst}>
            Cadastrar a primeira
          </Button>
        }
      />
    );
  }

  return (
    <Stack gap={2}>
      {songs.map((song) => {
        const status = statusLabels[song.status];
        const onScreen = song.links.some((link) => link.url === activeUrl);
        return (
          <Stack
            key={song.id}
            className="song-card"
            gap={4}
            px={10}
            py={8}
            data-active={onScreen || undefined}
            onClick={(event) => onSongRowClick(event, () => song.links[0] && openLink(song, song.links[0]))}
            style={{
              borderRadius: "var(--mantine-radius-sm)",
              background: onScreen ? "var(--mantine-primary-color-light)" : undefined,
              cursor: "pointer",
            }}
          >
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Text
                component="button"
                type="button"
                fw={600}
                size="sm"
                truncate="end"
                onClick={() => song.links[0] && openLink(song, song.links[0])}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}
              >
                {song.title}
              </Text>
              <Tooltip label={status.text}>
                <Box
                  role="img"
                  aria-label={status.text}
                  w={8}
                  h={8}
                  style={{
                    flex: "0 0 8px",
                    borderRadius: "50%",
                    background: `var(--mantine-color-${status.color}-filled)`,
                  }}
                />
              </Tooltip>
            </Group>
            <Text size="sm" c="gray.5" truncate="end">
              {song.artist}
            </Text>
            <Group gap={6} mt={2}>
              {song.links.map((link) => (
                <SongLinkButton key={link.id} song={song} link={link} />
              ))}
            </Group>
          </Stack>
        );
      })}
    </Stack>
  );
}
