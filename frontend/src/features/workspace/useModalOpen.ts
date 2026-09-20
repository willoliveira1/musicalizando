import { useEffect, useState } from "react";

const MODAL = '[role="dialog"][aria-modal="true"]';

// Diz se há uma janela de diálogo aberta. A janela nativa dos sites bloqueados
// cobre tudo o que o app desenha, então ela precisa sumir enquanto um diálogo
// estiver na tela.
export function useModalOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const check = () => setOpen(document.querySelector(MODAL) !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    return () => observer.disconnect();
  }, []);

  return open;
}
