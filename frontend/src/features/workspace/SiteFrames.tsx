import { Box, Center, Loader, Stack, Text } from "@mantine/core";
import { useEffect, useRef } from "react";
import { useEmbeddableMany } from "../../api/linkInfo";
import type { OpenTab } from "../../api/uiState";
import { siteTarget } from "../../lib/tabs/sites";
import { desiredSiteWindows } from "../../lib/tabs/siteWindows";
import { log } from "../../log";
import { providerLabels } from "../songs/labels";
import { useModalOpen } from "./useModalOpen";
import { useSiteWindows } from "./useSiteWindows";
import { useWorkspace } from "./WorkspaceProvider";

const iframeAllow = "autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write";

// Fica fora do Outlet: os sites carregados continuam vivos em qualquer página
// (um vídeo continua tocando). Só a aba ativa aparece, e só na rota da aba.
// Sites que proíbem ser embutidos não usam iframe: eles aparecem numa janela
// nativa colada nesta área, cuidada pelo Go (Etapa 14).
export function SiteFrames() {
  const { tabs, activeUrl, loaded, reloadKeys, onSiteView, drawerOpen } = useWorkspace();
  const area = useRef<HTMLDivElement>(null);
  const modalOpen = useModalOpen();

  // Sites desconhecidos: o backend confere os cabeçalhos antes de decidir.
  const toCheck = tabs.filter((tab) => siteTarget(tab.url, tab.provider).mode === "check").map((tab) => tab.url);
  const check = useEmbeddableMany(toCheck);

  const isWindowMode = (tab: OpenTab) => {
    const mode = siteTarget(tab.url, tab.provider).mode;
    return mode === "window" || check.blocked.has(tab.url);
  };

  const windows = desiredSiteWindows({
    tabs,
    loaded,
    activeUrl,
    isWindowMode,
    onSiteView,
    drawerOpen,
    modalOpen,
  });
  useSiteWindows(windows, area);

  useEffect(() => {
    for (const url of check.blocked) {
      log.info("site.embeddable", { url, embeddable: false, checked: true, reason: "blocked" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [[...check.blocked].join(",")]);

  const active = tabs.find((tab) => tab.url === activeUrl);
  const activeIsWindow = active !== undefined && isWindowMode(active);

  return (
    <Box ref={area} style={{ position: "absolute", inset: 0, display: onSiteView ? "block" : "none" }}>
      {tabs
        .filter((tab) => loaded.includes(tab.url) && !isWindowMode(tab))
        .map((tab) => (
          <Box
            key={tab.url}
            style={{ position: "absolute", inset: 0, display: tab.url === activeUrl ? "block" : "none" }}
          >
            {check.pending.has(tab.url) ? (
              <Center h="100%">
                <Loader />
              </Center>
            ) : (
              <SiteFrame tab={tab} reloadKey={reloadKeys[tab.url] ?? 0} />
            )}
          </Box>
        ))}

      {/* O site abre numa janela por cima desta área. Este texto só aparece
          enquanto ela está escondida (gaveta aberta, diálogo, outra página). */}
      {activeIsWindow && active && (
        <Center h="100%">
          <Stack align="center" gap={4}>
            <Text c="dimmed">{providerLabels[active.provider].text}</Text>
            <Text c="dimmed" size="sm">
              Este site abre numa janela encaixada aqui.
            </Text>
          </Stack>
        </Center>
      )}
    </Box>
  );
}

function SiteFrame({ tab, reloadKey }: { tab: OpenTab; reloadKey: number }) {
  const target = siteTarget(tab.url, tab.provider);

  return (
    <iframe
      key={reloadKey}
      src={target.src}
      title={tab.title}
      allow={iframeAllow}
      allowFullScreen
      style={{ width: "100%", height: "100%", border: 0, display: "block" }}
    />
  );
}
