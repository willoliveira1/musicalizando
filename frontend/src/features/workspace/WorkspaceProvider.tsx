import { Center, Loader } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { openUrl } from "../../api/desktop";
import { useTabLimits } from "../../api/settings";
import type { Song, SongLink } from "../../api/songs";
import { emptyUiState, fetchUiState, saveUiState, type OpenTab, type UiState } from "../../api/uiState";
import { notifyError, notifyErrorMessage } from "../../components/notify";
import { shortcutAction } from "../../lib/tabs/shortcuts";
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
  close: (url: string) => void;
  reload: (url: string) => void;

  drawerOpen: boolean;
  toggleDrawer: () => void;
  closeDrawer: () => void;
  openFullList: () => void;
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
  const [drawerOpen, setDrawerOpen] = useState(false);

  const limitsQuery = useTabLimits();
  const limits: TabLimitsValue = limitsQuery.data ?? defaultTabLimits;

  useSaveState(state, initial);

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
    setState((prev) => enforceOpenLimit(prev, limits.maxOpen));
  }, [limits.maxOpen]);

  useEffect(() => {
    setLoaded((prev) => nextLoaded(prev, state, limits.maxLoaded));
  }, [state, limits.maxLoaded]);

  // A gaveta só existe por cima de um site.
  useEffect(() => {
    if (!onSiteView || state.tabs.length === 0) {
      setDrawerOpen(false);
    }
  }, [onSiteView, state.tabs.length]);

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
      if (siteTarget(link.url, link.provider).mode === "browser") {
        setDrawerOpen(false);
        openUrl(link.url).catch(notifyError);
        return;
      }
      setDrawerOpen(false);
      const title = `${song.title} — ${providerLabels[link.provider].text}`;
      setState((prev) => openTab(prev, { url: link.url, title, provider: link.provider }, limits, now()));
      navigate(SITE_VIEW_PATH);
    },
    [limits, navigate],
  );

  const activate = useCallback(
    (url: string) => {
      setState((prev) => activateTab(prev, url, now()));
      navigate(SITE_VIEW_PATH);
    },
    [navigate],
  );

  const close = useCallback(
    (url: string) => {
      const next = closeTab(state, url);
      setState(next);
      if (next.tabs.length === 0 && onSiteView) {
        navigate("/");
      }
    },
    [state, onSiteView, navigate],
  );

  const reload = useCallback((url: string) => {
    setReloadKeys((prev) => ({ ...prev, [url]: (prev[url] ?? 0) + 1 }));
  }, []);

  // Com abas abertas, "Repertório" abre e fecha a gaveta por cima do site.
  const toggleDrawer = useCallback(() => {
    if (drawerOpen) {
      setDrawerOpen(false);
      return;
    }
    if (!onSiteView) {
      navigate(SITE_VIEW_PATH);
    }
    setDrawerOpen(true);
  }, [drawerOpen, onSiteView, navigate]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  // Repertório em tela cheia (editar, excluir, filtros) com as abas abertas.
  const openFullList = useCallback(() => {
    setDrawerOpen(false);
    navigate("/");
  }, [navigate]);

  useShortcuts({
    drawerOpen,
    onSiteView,
    activeUrl: state.activeUrl,
    closeDrawer,
    closeTab: close,
    reloadTab: reload,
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
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

// Salva cada mudança agrupando as seguidas (300 ms). Trocar de aba não gera
// backup: o backend não marca o banco como alterado para /api/ui-state.
function useSaveState(state: UiState, initial: UiState) {
  const saveFailed = useRef(false);
  const lastSaved = useRef(initial);

  const save = useDebouncedCallback(
    (next: UiState) => {
      saveUiState(next)
        .then(() => {
          saveFailed.current = false;
        })
        .catch(() => {
          if (!saveFailed.current) {
            saveFailed.current = true;
            notifyErrorMessage("Não foi possível salvar o estado das abas");
          }
        });
    },
    { delay: 300, flushOnUnmount: true },
  );

  useEffect(() => {
    if (state === lastSaved.current) {
      return;
    }
    lastSaved.current = state;
    save(state);
  }, [state, save]);

  useEffect(() => {
    const flush = () => save.flush();
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [save]);
}

type ShortcutDeps = {
  drawerOpen: boolean;
  onSiteView: boolean;
  activeUrl: string;
  closeDrawer: () => void;
  closeTab: (url: string) => void;
  reloadTab: (url: string) => void;
};

// Esc e F5 chegam por dois caminhos: o keydown da página (foco no app) e o
// evento app-shortcut do atalho nativo (foco dentro de um site). A regra de
// qual ação tomar fica em shortcutAction.
function useShortcuts({ drawerOpen, onSiteView, activeUrl, closeDrawer, closeTab, reloadTab }: ShortcutDeps) {
  const lastFullscreenExit = useRef(0);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) {
        lastFullscreenExit.current = Date.now();
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const run = (key: "escape" | "reload", source: "native" | "page", windowFullscreen = false) => {
      const action = shortcutAction({
        key,
        source,
        focusInSite: document.activeElement?.tagName === "IFRAME",
        modalOpen: document.querySelector('[role="dialog"][aria-modal="true"]') !== null,
        drawerOpen,
        fullscreen: document.fullscreenElement !== null,
        justLeftFullscreen: Date.now() - lastFullscreenExit.current < 500,
        windowFullscreen,
        onSiteView,
        hasActiveTab: activeUrl !== "",
      });
      switch (action) {
        case "closeDrawer":
          closeDrawer();
          break;
        case "exitFullscreen":
          document.exitFullscreen().catch(() => {});
          break;
        case "closeTab":
          closeTab(activeUrl);
          break;
        case "reloadTab":
          reloadTab(activeUrl);
          break;
      }
      return action;
    };

    // detail vem do Go (desktop.ShortcutJS): {key, windowFullscreen}.
    const onShortcut = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string; windowFullscreen?: boolean }>).detail ?? {};
      run(detail.key === "reload" ? "reload" : "escape", "native", detail.windowFullscreen === true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        run("escape", "page");
      } else if (e.key === "F5" && run("reload", "page") === "reloadTab") {
        e.preventDefault();
      }
    };

    window.addEventListener("app-shortcut", onShortcut);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("app-shortcut", onShortcut);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, onSiteView, activeUrl, closeDrawer, closeTab, reloadTab]);
}
