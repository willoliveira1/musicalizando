import { useDebouncedCallback } from "@mantine/hooks";
import { useEffect, useRef } from "react";
import { saveUiState, type UiState } from "../../api/uiState";
import { notifyErrorMessage } from "../../components/notify";
import { errorFields } from "../../lib/log/errors";
import { log } from "../../log";

// Salva cada mudança agrupando as seguidas (300 ms). Trocar de aba não gera
// backup: o backend não marca o banco como alterado para /api/ui-state.
export function useSaveState(state: UiState, initial: UiState) {
  const saveFailed = useRef(false);
  const lastSaved = useRef(initial);

  const save = useDebouncedCallback(
    (next: UiState) => {
      saveUiState(next)
        .then(() => {
          saveFailed.current = false;
          log.debug("ui_state.saved", {
            tabs: next.tabs.length,
            active_url: next.activeUrl,
            sidebar_collapsed: next.sidebarCollapsed,
          });
        })
        .catch((error: unknown) => {
          log.warn("ui_state.save_failed", { message: errorFields(error).message });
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

