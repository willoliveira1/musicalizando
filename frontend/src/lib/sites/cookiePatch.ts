// Dentro de uma aba, o navegador barra cookies SameSite=Lax — e os do Cifra
// Club são todos Lax. Este script, instalado em toda página nova do site pelo
// canal DevTools (Etapa 15), faz as gravações saírem como SameSite=None;
// Secure, que passam. Sem ele o site não guarda nada: o aviso de cookies volta
// sempre e "Trocar para versão anterior" não gruda.

export type CifraClubVersion = "current" | "legacy";

// Cookie que o Cifra Club usa para escolher o layout: next = versão atual.
const TABPAGE = { current: "next", legacy: "default" } as const;

export const COOKIE_PATCH_HOST = "cifraclub.com.br";

export function cookiePatchSource(version: CifraClubVersion): string {
  return `(function () {
  if (!/(^|\.)${COOKIE_PATCH_HOST.replace(/\./g, "\\.")}$/.test(location.hostname)) return;
  try {
    var desc = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
    Object.defineProperty(Document.prototype, "cookie", {
      configurable: true,
      get: function () { return desc.get.call(this); },
      set: function (value) {
        var text = String(value);
        if (!/samesite=/i.test(text)) text += "; SameSite=None";
        if (!/secure/i.test(text)) text += "; Secure";
        desc.set.call(this, text);
      },
    });
    document.cookie = "tabpage=${TABPAGE[version]}; path=/; domain=.${COOKIE_PATCH_HOST}; max-age=31536000";
  } catch (e) {
    console.warn("remendo de cookies falhou", e);
  }
})();`;
}

// Endereços que devem ser recarregados quando a versão muda.
export function isCifraClubUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith(COOKIE_PATCH_HOST);
  } catch {
    return false;
  }
}
