import { useState } from "react";
import { Button, Group, Menu, Modal, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import { useSongGenres, useUpdateSongGenre, type Song } from "../../api/songs";
import { notifyError } from "../../components/notify";
import { log } from "../../log";

// A coluna Estilo é um menu, como o de status: dá para trocar direto na lista,
// escolhendo um estilo já usado ou criando um novo.
export function SongGenreMenu({ song }: { song: Song }) {
  const genres = useSongGenres();
  const update = useUpdateSongGenre();
  const [novoAberto, setNovoAberto] = useState(false);
  const [novo, setNovo] = useState("");

  const choose = (genre: string) => {
    if (genre === song.genre) return;
    log.info("song.genre_changed", { id: song.id, from: song.genre, to: genre });
    update.mutate({ id: song.id, genre }, { onError: notifyError });
  };

  const salvarNovo = () => {
    const genre = novo.trim();
    setNovoAberto(false);
    setNovo("");
    if (genre !== "") choose(genre);
  };

  return (
    <>
      <Menu position="bottom-start" withinPortal>
        <Menu.Target>
          <UnstyledButton
            aria-label={`Estilo de ${song.title}: ${song.genre === "" ? "sem estilo" : song.genre}`}
            style={{ cursor: "pointer" }}
          >
            <Group gap={4} wrap="nowrap">
              <Text size="sm" c={song.genre === "" ? "dimmed" : undefined}>
                {song.genre === "" ? "—" : song.genre}
              </Text>
              <IconChevronDown size={12} />
            </Group>
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          {(genres.data?.items ?? []).map((genre) => (
            <Menu.Item
              key={genre}
              leftSection={genre === song.genre ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
              onClick={() => choose(genre)}
            >
              {genre}
            </Menu.Item>
          ))}
          <Menu.Divider />
          <Menu.Item onClick={() => setNovoAberto(true)}>Novo estilo…</Menu.Item>
          {song.genre !== "" && <Menu.Item onClick={() => choose("")}>Limpar</Menu.Item>}
        </Menu.Dropdown>
      </Menu>

      <Modal opened={novoAberto} onClose={() => setNovoAberto(false)} title="Novo estilo">
        <TextInput
          label="Nome do estilo"
          data-autofocus
          value={novo}
          onChange={(e) => setNovo(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") salvarNovo();
          }}
        />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setNovoAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={salvarNovo}>Salvar</Button>
        </Group>
      </Modal>
    </>
  );
}
