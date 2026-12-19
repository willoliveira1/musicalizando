import { ActionIcon, Badge, Tooltip } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { Link } from "react-router";
import { useUpdateStatus } from "../api/update";
import { settingsScreen } from "./navScreens";

const LABEL = "Nova versão disponível";

// Aviso de versão nova junto da versão na barra lateral (Etapa 31): leva a
// Configurações, onde fica o "Atualizar e reiniciar".
export function UpdateBadge({ compact }: { compact?: boolean }) {
  const status = useUpdateStatus();
  if (status.data?.status !== "available") return null;

  const titulo = `${LABEL}: ${status.data.latest}`;

  if (compact) {
    return (
      <Tooltip label={titulo} position="right">
        <ActionIcon component={Link} to={settingsScreen.path} size={36} variant="light" color="blue" aria-label={LABEL}>
          <IconDownload size={20} />
        </ActionIcon>
      </Tooltip>
    );
  }

  return (
    <Tooltip label={titulo}>
      <Badge
        component={Link}
        to={settingsScreen.path}
        size="xs"
        variant="light"
        color="blue"
        aria-label={LABEL}
        style={{ cursor: "pointer" }}
      >
        nova versão
      </Badge>
    </Tooltip>
  );
}
