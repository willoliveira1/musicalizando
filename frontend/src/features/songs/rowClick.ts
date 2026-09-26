import type { MouseEvent } from "react";
import { clickOpensSong, type ClickedNode } from "../../lib/songs/rowClick";

// Liga a decisão pura ao evento da tela: monta o caminho do que foi clicado
// até a linha e, se nenhum controle estiver no meio, abre a música.
export function onSongRowClick(event: MouseEvent<HTMLElement>, open: () => void) {
  const path: ClickedNode[] = [];
  let node = event.target as Element | null;
  while (node && node !== event.currentTarget) {
    path.push({ tag: node.tagName, role: node.getAttribute("role") });
    node = node.parentElement;
  }
  if (clickOpensSong(path)) open();
}
