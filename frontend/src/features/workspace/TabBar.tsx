import { ActionIcon, Box, Group, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { IconExternalLink, IconMinus, IconPlus, IconRefresh, IconX } from "@tabler/icons-react";
import type { KeyboardEvent } from "react";
import type { OpenTab } from "../../api/uiState";
import { zoomLabel } from "../../lib/sites/zoom";
import { providerLabels } from "../songs/labels";
import { openUrl } from "../../api/desktop";
import { notifyError } from "../../components/notify";
import { useWorkspace } from "./WorkspaceProvider";

// Abaixo desta largura a aba mostra só o ícone (e o × só na ativa), como no Chrome.
const compactWidth = 90;

export function TabBar() {
  const { tabs, activeUrl, onSiteView, activate, close, reload, zoom, applyZoom } = useWorkspace();
  const naAba = onSiteView && activeUrl !== "";

  return (
    <Group h="100%" gap={0} wrap="nowrap" bg="dark.8">
      <Box
        role="tablist"
        aria-label="Abas abertas"
        h="100%"
        style={{ display: "flex", flex: 1, minWidth: 0, overflow: "hidden" }}
      >
        {tabs.map((tab) => (
          <TabItem
            key={tab.url}
            tab={tab}
            selected={onSiteView && tab.url === activeUrl}
            onActivate={() => activate(tab.url)}
            onClose={() => close(tab.url)}
          />
        ))}
      </Box>
      {/* Zoom do site da aba (Etapa 24): clicar na porcentagem volta a 100%. */}
      <Group gap={2} wrap="nowrap" ml={8}>
        <Tooltip label="Diminuir o zoom (Ctrl+−)">
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label="Diminuir o zoom"
            disabled={!naAba}
            onClick={() => applyZoom("zoomOut")}
          >
            <IconMinus size={16} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Voltar ao tamanho normal (Ctrl+0)">
          <UnstyledButton
            aria-label={`Zoom do site: ${zoomLabel(zoom)}`}
            disabled={!naAba}
            onClick={() => applyZoom("zoomReset")}
          >
            <Text size="xs" c={naAba ? undefined : "dimmed"} w={40} ta="center">
              {zoomLabel(zoom)}
            </Text>
          </UnstyledButton>
        </Tooltip>
        <Tooltip label="Aumentar o zoom (Ctrl+=)">
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label="Aumentar o zoom"
            disabled={!naAba}
            onClick={() => applyZoom("zoomIn")}
          >
            <IconPlus size={16} />
          </ActionIcon>
        </Tooltip>
      </Group>

      <Tooltip label="Abrir no navegador">
        <ActionIcon
          variant="subtle"
          color="gray"
          ml={8}
          aria-label="Abrir no navegador"
          disabled={!onSiteView || !activeUrl}
          onClick={() => openUrl(activeUrl).catch(notifyError)}
        >
          <IconExternalLink size={16} />
        </ActionIcon>
      </Tooltip>
      <ActionIcon
        variant="subtle"
        color="gray"
        mx={8}
        aria-label="Recarregar aba"
        disabled={!onSiteView || !activeUrl}
        onClick={() => reload(activeUrl)}
      >
        <IconRefresh size={16} />
      </ActionIcon>
    </Group>
  );
}

type TabItemProps = {
  tab: OpenTab;
  selected: boolean;
  onActivate: () => void;
  onClose: () => void;
};

function TabItem({ tab, selected, onActivate, onClose }: TabItemProps) {
  const { ref, width } = useElementSize();
  const compact = width > 0 && width < compactWidth;
  const Icon = providerLabels[tab.provider].icon;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate();
    }
  };

  return (
    <Tooltip label={tab.title} openDelay={500}>
      <Box
        ref={ref}
        role="tab"
        tabIndex={0}
        aria-label={tab.title}
        aria-selected={selected}
        onClick={onActivate}
        onKeyDown={onKeyDown}
        h="100%"
        px={compact ? 6 : 10}
        style={{
          flex: "0 1 220px",
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: compact ? "center" : undefined,
          gap: 8,
          cursor: "pointer",
          fontSize: 13,
          color: selected ? "var(--mantine-color-text)" : "var(--mantine-color-dimmed)",
          background: selected ? "var(--mantine-color-body)" : undefined,
          borderBottom: `2px solid ${selected ? "var(--mantine-primary-color-filled)" : "transparent"}`,
        }}
      >
        <Icon
          size={15}
          style={{ flex: "0 0 15px" }}
          color={selected ? "var(--mantine-primary-color-light-color)" : undefined}
        />
        {!compact && (
          <Text span size="13px" truncate="end" style={{ flex: 1, minWidth: 0 }}>
            {tab.title}
          </Text>
        )}
        {(!compact || selected) && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size={18}
            aria-label={`Fechar aba ${tab.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            <IconX size={12} />
          </ActionIcon>
        )}
      </Box>
    </Tooltip>
  );
}
