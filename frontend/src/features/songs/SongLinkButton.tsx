import { Button } from "@mantine/core";
import type { Song, SongLink } from "../../api/songs";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { providerLabels } from "./labels";

// Todos os links abrem dentro do app (sites que proíbem ser embutidos usam a
// janela colada da Etapa 14).
export function SongLinkButton({ song, link }: { song: Song; link: SongLink }) {
  const { openLink } = useWorkspace();
  const { text, icon: Icon } = providerLabels[link.provider];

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
