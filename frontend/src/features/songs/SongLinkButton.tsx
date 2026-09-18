import { Button } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import type { Song, SongLink } from "../../api/songs";
import { openMode } from "../../lib/tabs/sites";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { providerLabels } from "./labels";

// Ultimate Guitar e Songsterr abrem no navegador: o botão mostra o ícone de
// "sai do app" no lugar do ícone do site.
export function SongLinkButton({ song, link }: { song: Song; link: SongLink }) {
  const { openLink } = useWorkspace();
  const { text, icon: Icon } = providerLabels[link.provider];
  const external = openMode(link.provider) === "browser";

  return (
    <Button
      size="compact-xs"
      variant={external ? "default" : "light"}
      leftSection={external ? <IconExternalLink size={14} /> : <Icon size={14} />}
      onClick={() => openLink(song, link)}
    >
      {text}
    </Button>
  );
}
