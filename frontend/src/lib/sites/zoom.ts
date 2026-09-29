// Zoom por site (Etapa 24). Cada domínio guarda o seu, como no navegador: a
// cifra pode ficar grande para ler de longe enquanto o vídeo segue normal.
//
// Provado no app de verdade: nas abas embutidas o zoom vai no próprio
// `iframe` (a página do site reflui, o viewport encolhe); na janela colada
// vai pelas medidas do dispositivo, pelo canal DevTools.

export type SiteZoomMap = Record<string, number>;

// Os passos que os botões e os atalhos percorrem.
export const ZOOM_STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;

export const DEFAULT_ZOOM = 1;

// O domínio é a chave: vale para todas as páginas do mesmo site.
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function zoomFor(map: SiteZoomMap, url: string): number {
  const host = hostOf(url);
  const zoom = host === "" ? undefined : map[host];
  return typeof zoom === "number" && zoom > 0 ? zoom : DEFAULT_ZOOM;
}

// nextZoom anda um passo para cima ou para baixo, parando nas pontas.
export function nextZoom(current: number, dir: "in" | "out"): number {
  const passos = [...ZOOM_STEPS];
  if (dir === "in") {
    return passos.find((passo) => passo > current + 0.001) ?? passos[passos.length - 1];
  }
  return [...passos].reverse().find((passo) => passo < current - 0.001) ?? passos[0];
}

// withZoom devolve o mapa com o site no zoom pedido. Voltar a 100% tira a
// entrada, para o mapa não crescer com o que não tem nada de especial.
export function withZoom(map: SiteZoomMap, url: string, zoom: number): SiteZoomMap {
  const host = hostOf(url);
  if (host === "") return map;

  const next = { ...map };
  if (Math.abs(zoom - DEFAULT_ZOOM) < 0.001) {
    delete next[host];
  } else {
    next[host] = zoom;
  }
  return next;
}

export function zoomLabel(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}
