import { useEffect, useRef } from "react";
import { shortcutAction } from "../../lib/tabs/shortcuts";
import { log } from "../../log";
import type { CloseReason } from "./WorkspaceProvider";

type ShortcutDeps = {
  drawerOpen: boolean;
  onSiteView: boolean;
  activeUrl: string;
  closeDrawer: () => void;
  closeTab: (url: string, reason: CloseReason, extra?: Record<string, unknown>) => void;
  reloadTab: (url: string, reason: "button" | "shortcut") => void;
};

// Esc e F5 chegam por dois caminhos: o keydown da página (foco no app) e o
// evento app-shortcut do atalho nativo (foco dentro de um site). A regra de
// qual ação tomar fica em shortcutAction.
export function useShortcuts({ drawerOpen, onSiteView, activeUrl, closeDrawer, closeTab, reloadTab }: ShortcutDeps) {
  const lastFullscreenExit = useRef(0);

  useEffect(() => {
    const onChange = () => {
      log.info("fullscreen.change", {
        active: document.fullscreenElement !== null,
        element: document.fullscreenElement?.tagName ?? "",
      });
      if (!document.fullscreenElement) {
        lastFullscreenExit.current = Date.now();
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const run = (key: "escape" | "reload", source: "native" | "page", windowFullscreen = false) => {
      const ctx = {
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
      } as const;
      const action = shortcutAction(ctx);
      const shortcutFields = {
        key,
        shortcut_source: source,
        focus_in_site: ctx.focusInSite,
        fullscreen: ctx.fullscreen,
        window_fullscreen: ctx.windowFullscreen,
      };
      log.info("shortcut", {
        key,
        source,
        action,
        focus_in_site: ctx.focusInSite,
        modal_open: ctx.modalOpen,
        drawer_open: ctx.drawerOpen,
        fullscreen: ctx.fullscreen,
        just_left_fullscreen: ctx.justLeftFullscreen,
        window_fullscreen: ctx.windowFullscreen,
        on_site_view: ctx.onSiteView,
      });
      switch (action) {
        case "closeDrawer":
          closeDrawer();
          break;
        case "exitFullscreen":
          document.exitFullscreen().catch(() => {});
          break;
        case "closeTab":
          closeTab(activeUrl, "shortcut", shortcutFields);
          break;
        case "reloadTab":
          reloadTab(activeUrl, "shortcut");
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
