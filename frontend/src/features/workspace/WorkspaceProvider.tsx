import { Center, Loader } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useSiteSettings, useSiteZoom, useTabLimits, useUpdateSiteZoom } from "../../api/settings";
import type { Song, SongLink } from "../../api/songs";
import { emptyUiState, fetchUiState, type OpenTab, type UiState } from "../../api/uiState";
import { log } from "../../log";
import { useDrawer } from "./useDrawer";
import { useSaveState } from "./useSaveState";
import { useShortcuts } from "./useShortcuts";
import { notifyError } from "../../components/notify";
import { useSiteChannel } from "./useSiteChannel";
import { nextZoom, withZoom, zoomFor } from "../../lib/sites/zoom";
import type { ZoomKey } from "../../lib/tabs/shortcuts";
import { siteTarget } from "../../lib/tabs/sites";
import {
  activateTab,
  closeTab,
  defaultTabLimits,
  enforceOpenLimit,
  nextLoaded,
  openTab,
  type TabLimitsValue,
} from "../../lib/tabs/tabs";
import { providerLabels } from "../songs/labels";

export const SITE_VIEW_PATH = "/aba";

// Por que a aba fechou, para o log (tab.close).
export type CloseReason = "button" | "shortcut" | "blocked_site";

// URLs que estavam em before e sumiram em after.
const removedUrls = (before: string[], after: string[]) => before.filter((url) => !after.includes(url));
const tabUrls = (s: UiState) => s.tabs.map((t) => t.url);

type WorkspaceContextValue = {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;

  tabs: OpenTab[];
  activeUrl: string;
  loaded: string[];
  reloadKeys: Record<string, number>;
  onSiteView: boolean;
  openLink: (song: Song, link: SongLink) => void;
  activate: (url: string) => void;
  close: (url: string, reason?: CloseReason, extra?: Record<string, unknown>) => void;
  reload: (url: string) => void;

  drawerOpen: boolean;
  toggleDrawer: () => void;
  closeDrawer: () => void;
  openFullList: () => void;
  // Zoom do site da aba ativa (Etapa 24).
  zoom: number;
  applyZoom: (key: ZoomKey) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace precisa estar dentro de WorkspaceProvider");
  }
  return ctx;
}

// Carrega o estado salvo antes de desenhar o layout, para a sidebar não
// "piscar" de completa para minimizada. Se a API falhar, usa o estado vazio.
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const query = useQuery({ queryKey: ["ui-state"], queryFn: fetchUiState, retry: false, staleTime: Infinity });

  if (query.isPending) {
    return (
      <Center h="100%">
        <Loader />
      </Center>
    );
  }

  return <WorkspaceState initial={query.data ?? emptyUiState}>{children}</WorkspaceState>;
}

const now = () => new Date().toISOString();

function WorkspaceState({ initial, children }: { initial: UiState; children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const onSiteView = location.pathname === SITE_VIEW_PATH;

  const [state, setState] = useState<UiState>(initial);
  // Ao abrir o app, só a aba ativa carrega.
  const [loaded, setLoaded] = useState<string[]>(initial.activeUrl ? [initial.activeUrl] : []);
  const [reloadKeys, setReloadKeys] = useState<Record<string, number>>({});
  const siteSettings = useSiteSettings();
  const siteZoom = useSiteZoom();

  const { drawerOpen, toggleDrawer, closeDrawer, openFullList } = useDrawer({
    onSiteView,
    tabCount: state.tabs.length,
  });

  const limitsQuery = useTabLimits();
  const limits: TabLimitsValue = limitsQuery.data ?? defaultTabLimits;

  useSaveState(state, initial);

  // Lista de abas sempre atual, para o recarregamento por site não depender
  // de quem chamou.
  const tabsRef = useRef(state.tabs);
  tabsRef.current = state.tabs;

  // Abre direto na aba que estava na tela ao fechar o app.
  const startedOnSite = useRef(false);
  useEffect(() => {
    if (!startedOnSite.current && initial.activeUrl) {
      startedOnSite.current = true;
      navigate(SITE_VIEW_PATH, { replace: true });
    }
  }, [initial.activeUrl, navigate]);

  // Limites mais baixos valem na hora.
  useEffect(() => {
    const next = enforceOpenLimit(state, limits.maxOpen);
    if (next !== state) {
      for (const url of removedUrls(tabUrls(state), tabUrls(next))) {
        log.info("tab.evicted", { url, max_open: limits.maxOpen, reason: "limit_lowered" });
      }
      setState(next);
    }
  }, [state, limits.maxOpen]);

  useEffect(() => {
    const next = nextLoaded(loaded, state, limits.maxLoaded);
    if (next !== loaded) {
      const open = tabUrls(state);
      for (const url of removedUrls(loaded, next).filter((u) => open.includes(u))) {
        log.debug("tab.unloaded", { url, max_loaded: limits.maxLoaded });
      }
      setLoaded(next);
    }
  }, [loaded, state, limits.maxLoaded]);

  // Só quando o valor muda de verdade: o modo estrito do React roda os efeitos
  // duas vezes ao montar, e isso duplicaria as linhas.
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    log.debug("nav", { path: location.pathname });
  }, [location.pathname]);

  // Sem aba ativa não há site para mostrar: volta ao Repertório.
  useEffect(() => {
    if (onSiteView && !state.activeUrl) {
      navigate("/", { replace: true });
    }
  }, [onSiteView, state.activeUrl, navigate]);

  const toggleSidebar = useCallback(() => {
    setState((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  }, []);

  const openLink = useCallback(
    (song: Song, link: SongLink) => {
      const target = siteTarget(link.url, link.provider);
      closeDrawer();
      const title = `${song.title} — ${providerLabels[link.provider].text}`;
      const alreadyOpen = state.tabs.some((t) => t.url === link.url);
      const next = openTab(state, { url: link.url, title, provider: link.provider }, limits, now());
      log.info("tab.open", { url: link.url, provider: link.provider, mode: target.mode, already_open: alreadyOpen });
      for (const url of removedUrls(tabUrls(state), tabUrls(next))) {
        log.info("tab.evicted", { url, max_open: limits.maxOpen, reason: "open_limit" });
      }
      setState(next);
      navigate(SITE_VIEW_PATH);
    },
    [state, limits, navigate],
  );

  const activate = useCallback(
    (url: string) => {
      log.debug("tab.activate", { url });
      setState((prev) => activateTab(prev, url, now()));
      navigate(SITE_VIEW_PATH);
    },
    [navigate],
  );

  const close = useCallback(
    (url: string, reason: CloseReason = "button", extra?: Record<string, unknown>) => {
      log.info("tab.close", { url, reason, ...extra });
      const next = closeTab(state, url);
      setState(next);
      if (next.tabs.length === 0 && onSiteView) {
        navigate("/");
      }
    },
    [state, onSiteView, navigate],
  );

  const reload = useCallback((url: string, reason: "button" | "shortcut" = "button") => {
    log.info("tab.reload", { url, reason });
    setReloadKeys((prev) => ({ ...prev, [url]: (prev[url] ?? 0) + 1 }));
  }, []);

  // Recarrega as abas que casam com o filtro (usado quando a versão do Cifra
  // Club ou o tema escuro dos sites muda).
  const reloadSites = useCallback(
    (matches: (url: string) => boolean) => {
      for (const tab of tabsRef.current) {
        if (matches(tab.url)) {
          reload(tab.url, "button");
        }
      }
    },
    [reload],
  );

  // O canal DevTools dos sites: cookies (Etapa 15) e tema escuro (16 e 17).
  const channelState = useMemo(
    () => ({
      version: siteSettings.data?.cifraClubVersion ?? ("current" as const),
      theme: siteSettings.data?.darkTheme ?? ("off" as const),
      zoom: siteZoom.data?.items ?? {},
    }),
    [siteSettings.data?.cifraClubVersion, siteSettings.data?.darkTheme, siteZoom.data?.items],
  );
  useSiteChannel(channelState, reloadSites);

  // Zoom do site da aba ativa (Etapa 24).
  const zoomMap = siteZoom.data?.items ?? {};
  const salvarZoom = useUpdateSiteZoom();
  const zoom = zoomFor(zoomMap, state.activeUrl);
  const applyZoom = useCallback(
    (key: ZoomKey) => {
      const url = state.activeUrl;
      if (url === "") return;
      const atual = zoomFor(zoomMap, url);
      const proximo = key === "zoomReset" ? 1 : nextZoom(atual, key === "zoomIn" ? "in" : "out");
      if (proximo === atual) return;
      log.info("site.zoom", { url, zoom: proximo });
      salvarZoom.mutate(withZoom(zoomMap, url, proximo), { onError: notifyError });
    },
    [state.activeUrl, zoomMap, salvarZoom],
  );

  useShortcuts({
    drawerOpen,
    onSiteView,
    activeUrl: state.activeUrl,
    closeDrawer,
    closeTab: close,
    reloadTab: reload,
    onZoom: applyZoom,
  });

  return (
    <WorkspaceContext.Provider
      value={{
        sidebarCollapsed: state.sidebarCollapsed,
        toggleSidebar,
        tabs: state.tabs,
        activeUrl: state.activeUrl,
        loaded,
        reloadKeys,
        onSiteView,
        openLink,
        activate,
        close,
        reload,
        drawerOpen,
        toggleDrawer,
        closeDrawer,
        openFullList,
        zoom,
        applyZoom,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

