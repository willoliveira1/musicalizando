import { Badge, Menu } from "@mantine/core";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import { useSongStatuses, useUpdateSongStatus, type Song, type SongStatus } from "../../api/songs";
import { notifyError } from "../../components/notify";
import { log } from "../../log";
import { fallbackStatusOrder, statusLabels } from "./labels";

// O selo de status vira um menu: dá para trocar direto na lista, sem abrir a
// janela de edição.
export function SongStatusMenu({ song }: { song: Song }) {
  const statuses = useSongStatuses().data?.items ?? fallbackStatusOrder;
  const update = useUpdateSongStatus();
  const label = statusLabels[song.status];

  const choose = (status: SongStatus) => {
    if (status === song.status) return;
    log.info("song.status_changed", { id: song.id, from: song.status, to: status });
    update.mutate({ id: song.id, status }, { onError: notifyError });
  };

  return (
    <Menu position="bottom-start" withinPortal>
      <Menu.Target>
        <Badge
          color={label.color}
          rightSection={<IconChevronDown size={12} />}
          // Sem largura máxima: "Sem status" e "Quero aprender" não podem
          // sair cortados como "SE…".
          maw="none"
          styles={{ label: { overflow: "visible", textOverflow: "clip" } }}
          style={{ cursor: "pointer", flexShrink: 0 }}
          role="button"
          aria-label={`Status de ${song.title}: ${label.text}`}
        >
          {label.text}
        </Badge>
      </Menu.Target>
      <Menu.Dropdown>
        {statuses.map((status) => (
          <Menu.Item
            key={status}
            leftSection={status === song.status ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
            onClick={() => choose(status)}
          >
            {statusLabels[status].text}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
