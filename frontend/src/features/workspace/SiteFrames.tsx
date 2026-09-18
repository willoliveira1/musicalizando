import { Box, Center, Loader } from "@mantine/core";
import { useEffect } from "react";
import { useEmbeddable } from "../../api/linkInfo";
import type { OpenTab } from "../../api/uiState";
import { siteTarget } from "../../lib/tabs/sites";
import { log } from "../../log";
import { BlockedSite } from "./BlockedSite";
import { useWorkspace } from "./WorkspaceProvider";

const iframeAllow = "autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write";

// Fica fora do Outlet: os sites carregados continuam vivos em qualquer página
// (um vídeo continua tocando). Só a aba ativa aparece, e só na rota da aba.
export function SiteFrames() {
  const { tabs, activeUrl, loaded, reloadKeys, onSiteView, close } = useWorkspace();

  return (
    <Box style={{ position: "absolute", inset: 0, display: onSiteView ? "block" : "none" }}>
      {tabs
        .filter((tab) => loaded.includes(tab.url))
        .map((tab) => (
          <Box
            key={tab.url}
            style={{ position: "absolute", inset: 0, display: tab.url === activeUrl ? "block" : "none" }}
          >
            <SiteFrame tab={tab} reloadKey={reloadKeys[tab.url] ?? 0} onClose={() => close(tab.url, "blocked_site")} />
          </Box>
        ))}
    </Box>
  );
}

function SiteFrame({ tab, reloadKey, onClose }: { tab: OpenTab; reloadKey: number; onClose: () => void }) {
  const target = siteTarget(tab.url, tab.provider);
  const check = useEmbeddable(tab.url, target.mode === "check");

  useEffect(() => {
    if (check.data) {
      log.info("site.embeddable", { url: tab.url, ...check.data });
    } else if (check.isError) {
      log.warn("site.embeddable", { url: tab.url, embeddable: true, checked: false, reason: "request_failed" });
    }
  }, [tab.url, check.data, check.isError]);

  if (target.mode === "check") {
    if (check.isPending) {
      return (
        <Center h="100%">
          <Loader />
        </Center>
      );
    }
    // Falha na própria conferência: tenta carregar mesmo assim.
    if (check.data?.embeddable === false) {
      return <BlockedSite url={tab.url} onClose={onClose} />;
    }
  }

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
