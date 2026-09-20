import { useDebouncedCallback } from "@mantine/hooks";
import { useEffect, useRef, type RefObject } from "react";
import { syncSiteWindows, type SiteArea } from "../../api/siteWindows";
import type { SiteWindowsState } from "../../lib/tabs/siteWindows";
import { log } from "../../log";

// A cada mudança (aba ativa, gaveta, página, tamanho da área), manda o estado
// desejado para o Go, que cria, esconde e posiciona as janelas dos sites.
export function useSiteWindows(state: SiteWindowsState, areaRef: RefObject<HTMLDivElement | null>) {
  const lastSent = useRef("");

  const send = useDebouncedCallback(
    () => {
      const element = areaRef.current;
      if (!element) return;

      const rect = element.getBoundingClientRect();
      const area: SiteArea = {
        x: rect.x,
        y: rect.y,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height),
        scale: window.devicePixelRatio || 1,
      };

      const payload = JSON.stringify({ state, area });
      if (payload === lastSent.current) return;
      lastSent.current = payload;

      syncSiteWindows(state, area).catch((error: unknown) => {
        lastSent.current = "";
        log.warn("site_window.sync_failed", { message: error instanceof Error ? error.message : String(error) });
      });
    },
    { delay: 100 },
  );

  useEffect(() => {
    send();
  }, [state, send]);

  // A área muda com a sidebar, a barra de abas e o tamanho da janela.
  useEffect(() => {
    const element = areaRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => send());
    observer.observe(element);
    return () => observer.disconnect();
  }, [areaRef, send]);
}
