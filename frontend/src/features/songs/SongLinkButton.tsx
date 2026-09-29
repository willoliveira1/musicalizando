import { ActionIcon, Button, Tooltip } from "@mantine/core";
import type { Song, SongLink } from "../../api/songs";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { providerLabels } from "./labels";

// Todos os links abrem dentro do app (sites que proíbem ser embutidos usam a
// janela colada da Etapa 14).
//
// Na lista completa o botão é só o ícone (Etapa 23): com o nome escrito, a
// coluna de links comia a largura e o nome da música quebrava em duas linhas.
// Na gaveta, onde os links ficam embaixo do nome, o texto continua.
export function SongLinkButton({ song, link, compact = false }: { song: Song; link: SongLink; compact?: boolean }) {
  const { openLink } = useWorkspace();
  const { text, icon: Icon } = providerLabels[link.provider];

  if (compact) {
    return (
      <Tooltip label={text}>
        <ActionIcon variant="light" size="md" aria-label={text} onClick={() => openLink(song, link)}>
          <Icon size={16} />
        </ActionIcon>
      </Tooltip>
    );
  }

  return (
    <Button
      size="compact-xs"
      variant="light"
      leftSection={<Icon size={14} />}
      onClick={() => openLink(song, link)}
    >
      {text}
    </Button>
  );
}
