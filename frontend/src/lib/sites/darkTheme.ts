// Tema escuro nos sites (Etapa 16): o app diz ao site que o usuário prefere
// tema escuro, e quem tem tema escuro passa a abrir escuro. Nada de inverter
// cores — site sem tema escuro continua claro.
//
// Medido no app de verdade: o Cifra Club vai de fundo rgb(255,255,255) para
// rgb(27,27,27), mas só na carga seguinte (o site decide o tema ao carregar).

export type DarkTheme = "on" | "off";

// Origem de onde o Wails serve a tela do app no Windows.
export const APP_ORIGIN = "http://wails.localhost";

// Parâmetros de Emulation.setEmulatedMedia: com a feature, o site vê
// "prefiro escuro"; sem nenhuma feature, a emulação é desfeita.
export function emulatedMediaParams(theme: DarkTheme): { features: { name: string; value: string }[] } {
  if (theme === "on") {
    return { features: [{ name: "prefers-color-scheme", value: "dark" }] };
  }
  return { features: [] };
}

// A tela do app é um alvo como os outros (e por ela o tema chega aos iframes
// das abas), mas nunca pode ser recarregada: o app inteiro piscaria.
export function isAppTarget(url: string): boolean {
  return url.startsWith(APP_ORIGIN);
}

// Só páginas interessam: iframes e service workers entram junto com a página
// que os criou.
export function isPageTarget(target: { type?: string }): boolean {
  return target.type === "page";
}
