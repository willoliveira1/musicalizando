import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { log } from "../../log";
import { SITE_VIEW_PATH } from "./WorkspaceProvider";

// A gaveta do Repertório: a lista compacta que aparece por cima do site.
// Com abas abertas, "Repertório" abre e fecha a gaveta em vez de trocar de
// página; "Abrir lista completa" leva para a tela inteira.
export function useDrawer({ onSiteView, tabCount }: { onSiteView: boolean; tabCount: number }) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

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

  // A gaveta só existe por cima de um site.
  useEffect(() => {
    if (!onSiteView || tabCount === 0) {
      setDrawerOpen(false);
    }
  }, [onSiteView, tabCount]);

  const lastOpen = useRef(drawerOpen);
  useEffect(() => {
    if (lastOpen.current === drawerOpen) return;
    lastOpen.current = drawerOpen;
    log.debug("drawer.toggle", { open: drawerOpen });
  }, [drawerOpen]);

  return { drawerOpen, toggleDrawer, closeDrawer, openFullList };
}
