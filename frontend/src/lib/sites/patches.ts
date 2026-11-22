// Quais remendos valem para cada página aberta pelo canal DevTools
// (Etapa 27).
//
// Até aqui o app instalava os três scripts em **toda** página: a do app, as
// abas embutidas e as janelas coladas. Dois deles (cookies e popups) só agem
// num site, então nas outras páginas eram interferência pura — e interferência
// num site que faz verificação "não sou um robô", como o Chordify, é o que
// pode fazer a verificação nunca passar.
//
// A tela do app continua recebendo tudo: os sites embutidos abrem em iframes
// dentro dela e é por ali que os scripts os alcançam (o app roda sem
// isolamento de sites justamente para isso — ver main.go).

import { isCifraClubUrl } from "./cookiePatch";
import { isAppTarget, type DarkTheme } from "./darkTheme";
import { isSongsterrUrl } from "./songsterrPatch";

export type Patches = {
  cookies: boolean;
  overlay: boolean;
  songsterr: boolean;
};

// Enquanto não se sabe que site é, vale instalar tudo: o script precisa estar
// no lugar antes da primeira carga da página, e quando a URL aparecer esta
// mesma conta tira o que não servir. A janela colada é anexada antes de
// navegar, e aí a URL chega vazia ou como "about:blank" — tratar só o vazio
// como desconhecido fazia o remendo do Songsterr perder a primeira carga e
// nunca agir.
function aindaNaoSeSabe(url: string): boolean {
  return !/^https?:\/\//i.test(url);
}

export function patchesFor(url: string, theme: DarkTheme): Patches {
  const app = isAppTarget(url) || aindaNaoSeSabe(url);
  return {
    cookies: app || isCifraClubUrl(url),
    // Escurecer por cima só existe com o tema escuro ligado, e aí vale para
    // qualquer site (é o caso dos que não têm tema escuro próprio).
    overlay: theme === "on",
    songsterr: app || isSongsterrUrl(url),
  };
}

// needsMetricsOverride diz se a janela colada precisa de medidas emuladas.
//
// Em 100% não precisa — e emular à toa custa caro: as medidas emuladas
// desencontram window.outerWidth/outerHeight e o devicePixelRatio do tamanho
// real da janela, que é um dos sinais que as verificações "não sou um robô"
// olham para decidir que não há uma pessoa ali.
export function needsMetricsOverride(zoom: number): boolean {
  return Math.abs(zoom - 1) >= 0.001;
}
