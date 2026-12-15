// Tema escuro "por cima" (Etapa 17). A emulação da Etapa 16 só funciona em
// site que tem tema escuro próprio; a versão anterior do Cifra Club, por
// exemplo, não tem. Quando a página continua clara, o app escurece ela.
//
// Medido no app de verdade (brilho da área da aba, em pixels): a versão
// anterior do Cifra Club sai de mediana 255 (branca) para 25 — o mesmo tom do
// fundo do app.
//
// As duas funções abaixo são **injetadas na página** pelo seu próprio código
// (`toString()`), então precisam ser autocontidas: nada de chamar helpers de
// fora, senão elas quebram dentro do site.

import { APP_ORIGIN } from "./darkTheme";

export const DARK_OVERLAY_STYLE_ID = "musicalizando-dark";

export type PageColors = {
  bodyBackground: string;
  htmlBackground: string;
  colorScheme: string;
};

export type FramePosition = {
  origin: string;
  isTop: boolean;
  parentIsTop: boolean;
};

// pageIsLight decide se a página continua clara depois de o site ter escolhido
// o tema dele. Autocontida de propósito (ver o comentário do topo).
export function pageIsLight(colors: PageColors): boolean {
  if (/dark/.test(colors.colorScheme)) return false; // o site já tem tema escuro

  // Fundo que o usuário enxerga: o do body, senão o do html, senão branco
  // (é o que o navegador pinta quando ninguém define nada).
  const cores = [colors.bodyBackground, colors.htmlBackground];
  for (const cor of cores) {
    const numeros = String(cor).match(/[\d.]+/g);
    if (!numeros || numeros.length < 3) continue;
    const alfa = numeros.length > 3 ? Number(numeros[3]) : 1;
    if (alfa === 0) continue; // transparente: quem pinta é o de trás
    const brilho = (Number(numeros[0]) + Number(numeros[1]) + Number(numeros[2])) / 3;
    return brilho > 128;
  }
  return true; // nada definido = branco
}

// shouldDarken diz onde o remendo pode agir: no site da aba e na janela
// colada, nunca na tela do app nem dentro de um anúncio embutido no site
// (esse é neto, não filho — inverter de novo o deixaria claro). A origem do
// app vem por parâmetro porque esta função roda dentro do site, onde as
// constantes do app não existem.
export function shouldDarken(frame: FramePosition, appOrigin: string): boolean {
  if (frame.origin === appOrigin) return false;
  return frame.isTop || frame.parentIsTop;
}

// O CSS do remendo. Três cuidados que a medição no app mostrou serem
// necessários:
//  - `color-scheme: light`: com dark, o navegador já pinta o fundo escuro e a
//    inversão o devolveria branco (a primeira tentativa parou em mediana 228);
//  - `invert(0.9)` em vez de 1: branco vira rgb(25,25,25), o tom do app, no
//    lugar de preto puro;
//  - mídia recebe o filtro contrário, senão as fotos ficam em negativo.
export function darkOverlayCss(): string {
  return `:root { color-scheme: light !important; }
html { filter: invert(0.9) hue-rotate(180deg) !important; background-color: #ffffff !important; }
img, video, iframe, canvas, svg, embed, object, picture,
[style*="background-image"] { filter: invert(0.9) hue-rotate(180deg) !important; }`;
}

// Script instalado em toda página nova dos sites (canal DevTools). Ele mede a
// página depois de carregada e só então decide escurecer.
export function darkOverlaySource(): string {
  return `(function () {
  var shouldDarken = ${shouldDarken.toString()};
  var pageIsLight = ${pageIsLight.toString()};
  var CSS = ${JSON.stringify(darkOverlayCss())};
  var ID = ${JSON.stringify(DARK_OVERLAY_STYLE_ID)};
  try {
    if (!shouldDarken({
      origin: location.origin,
      isTop: window === window.top,
      parentIsTop: window.parent === window.top,
    }, ${JSON.stringify(APP_ORIGIN)})) return;

    var aplicar = function () {
      if (document.getElementById(ID) || !document.body) return;
      var raiz = getComputedStyle(document.documentElement);
      if (!pageIsLight({
        bodyBackground: getComputedStyle(document.body).backgroundColor,
        htmlBackground: raiz.backgroundColor,
        colorScheme: raiz.colorScheme,
      })) return;
      var style = document.createElement("style");
      style.id = ID;
      style.textContent = CSS;
      document.documentElement.appendChild(style);
    };

    document.addEventListener("DOMContentLoaded", aplicar);
    window.addEventListener("load", aplicar);
    aplicar();
  } catch (e) {
    console.warn("tema escuro por cima falhou", e);
  }
})();`;
}
