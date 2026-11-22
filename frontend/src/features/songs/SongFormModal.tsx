import { useEffect, useState } from "react";
import {
  ActionIcon,
  Autocomplete,
  Button,
  Group,
  Loader,
  Modal,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { ApiError } from "../../api/client";
import {
  fetchLinkInfo,
  useCreateSong,
  useSongGenres,
  useSongStatuses,
  useUpdateSong,
  type Song,
  type SongInput,
  type SongStatus,
} from "../../api/songs";
import { notifyErrorMessage, notifySuccess } from "../../components/notify";
import { fallbackStatusOrder, statusLabels } from "./labels";
import { applyLinkInfo, isHttpUrl, mapSongErrors, type SongFormErrors } from "./songForm";

type SongFormModalProps = {
  opened: boolean;
  song: Song | null; // null = criar
  onClose: () => void;
};

export function SongFormModal({ opened, song, onClose }: SongFormModalProps) {
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [status, setStatus] = useState<SongStatus>("learning");
  const [genre, setGenre] = useState("");
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState<string[]>([""]);
  const [errors, setErrors] = useState<SongFormErrors>({ linkUrls: {} });
  const [linkInfoLoading, setLinkInfoLoading] = useState(false);

  const statusOptions = (useSongStatuses().data?.items ?? fallbackStatusOrder).map((value) => ({
    value,
    label: statusLabels[value].text,
  }));
  const genres = useSongGenres();
  const createSong = useCreateSong();
  const updateSong = useUpdateSong();
  const saving = createSong.isPending || updateSong.isPending;

  useEffect(() => {
    if (!opened) return;
    if (song) {
      setTitle(song.title);
      setArtist(song.artist);
      setStatus(song.status);
      setGenre(song.genre);
      setNotes(song.notes);
      setLinks(song.links.length > 0 ? song.links.map((l) => l.url) : [""]);
    } else {
      setTitle("");
      setArtist("");
      setStatus("learning");
      setGenre("");
      setNotes("");
      setLinks([""]);
    }
    setErrors({ linkUrls: {} });
  }, [opened, song]);

  async function handleFirstLinkInfo(url: string) {
    if (!isHttpUrl(url)) return;
    if (title.trim() !== "" && artist.trim() !== "") return;

    setLinkInfoLoading(true);
    try {
      const info = await fetchLinkInfo(url);
      const applied = applyLinkInfo({ title, artist }, info);
      setTitle(applied.title);
      setArtist(applied.artist);
    } catch {
      // preenchimento automático é best-effort: falha de rede não bloqueia o formulário
    } finally {
      setLinkInfoLoading(false);
    }
  }

  function updateLink(index: number, value: string) {
    setLinks((prev) => prev.map((l, i) => (i === index ? value : l)));
  }

  function addLink() {
    setLinks((prev) => (prev.length < 5 ? [...prev, ""] : prev));
  }

  function removeLink(index: number) {
    setLinks((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSubmit() {
    const input: SongInput = {
      title,
      artist,
      status,
      genre,
      notes,
      links: links.filter((url) => url.trim() !== "").map((url) => ({ url })),
    };

    const onError = (error: unknown) => {
      if (!(error instanceof ApiError)) return;
      setErrors(mapSongErrors(error.fields));
      // Erro sem campo (o 409 de música equivalente, por exemplo) não tem
      // onde aparecer no formulário: vai para o aviso.
      if (!error.fields) {
        notifyErrorMessage(error.message);
      }
    };

    if (song) {
      updateSong.mutate(
        { id: song.id, input },
        {
          onSuccess: () => {
            notifySuccess("Música salva");
            onClose();
          },
          onError,
        },
      );
    } else {
      createSong.mutate(input, {
        onSuccess: ({ song: salva, merged }) => {
          // Juntou com uma música que já existia (mesmo nome e artista, só com
          // outra acentuação ou pontuação): dizer isso é melhor do que
          // "Música salva" e o usuário não achar a linha nova na lista.
          notifySuccess(merged ? `Link adicionado a "${salva.title}"` : "Música salva");
          onClose();
        },
        onError,
      });
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={song ? "Editar música" : "Nova música"}>
      <Stack>
        {links.map((url, index) => (
          <Group key={index} align="flex-end" wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              label={index === 0 ? "Link" : undefined}
              aria-label={index === 0 ? undefined : `Link ${index + 1}`}
              data-autofocus={index === 0 || undefined}
              value={url}
              onChange={(e) => updateLink(index, e.currentTarget.value)}
              onBlur={index === 0 ? (e) => handleFirstLinkInfo(e.currentTarget.value) : undefined}
              onPaste={index === 0 ? (e) => handleFirstLinkInfo(e.clipboardData.getData("text")) : undefined}
              error={errors.linkUrls[index]}
              rightSection={index === 0 && linkInfoLoading ? <Loader size="xs" /> : undefined}
            />
            {index > 0 && (
              <ActionIcon color="red" variant="light" onClick={() => removeLink(index)} aria-label="Remover link">
                <IconTrash size={16} />
              </ActionIcon>
            )}
          </Group>
        ))}
        {errors.links && (
          <Text size="xs" c="red">
            {errors.links}
          </Text>
        )}
        {links.length < 5 && (
          <Button variant="subtle" size="xs" leftSection={<IconPlus size={14} />} onClick={addLink}>
            Adicionar outro link
          </Button>
        )}

        <TextInput
          label="Nome"
          required
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          error={errors.title}
        />
        <TextInput
          label="Artista"
          required
          value={artist}
          onChange={(e) => setArtist(e.currentTarget.value)}
          error={errors.artist}
        />
        <Select
          label="Status"
          data={statusOptions}
          value={status}
          onChange={(value) => setStatus((value as SongStatus) ?? "learning")}
          error={errors.status}
          allowDeselect={false}
        />
        <Autocomplete
          label="Estilo musical"
          placeholder="Rock, Blues, MPB…"
          description="Escolha um estilo já usado ou digite um novo."
          data={genres.data?.items ?? []}
          value={genre}
          onChange={setGenre}
          error={errors.genre}
        />
        <Textarea
          label="Anotações"
          autosize
          minRows={2}
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
          error={errors.notes}
        />

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={handleSubmit}>
            Salvar
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
