import type { Provider } from "../../api/songs";

export type OpenMode = "embed" | "check" | "window";

// Como cada site abre: embutido direto, embutido depois de conferir se o site
// aceita, ou numa janela nativa colada à área da aba (sites que proíbem ser
// embutidos, como Ultimate Guitar e Songsterr — Etapa 14).
export function openMode(provider: Provider): OpenMode {
  switch (provider) {
    case "cifraclub":
    case "youtube":
      return "embed";
    case "ultimateguitar":
    case "songsterr":
      return "window";
    default:
      return "check";
  }
}

// Sites que proíbem ser embutidos mas não são um provider do repertório — eles
// chegam como "other" e cairiam no "check". Deixar explícito poupa uma ida ao
// site e, no caso do Chordify, acerta sempre: hoje o "check" só o manda para a
// janela porque é o desafio do Cloudflare que traz o X-Frame-Options, então um
// dia em que o site respondesse sem desafio ele iria para o iframe e o desafio
// seguinte não teria como ser resolvido (Etapa 27).
const windowHosts = ["chordify.net"];

export function isWindowHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^(www\.|m\.)/, "");
    return windowHosts.some((known) => host === known || host.endsWith(`.${known}`));
  } catch {
    return false;
  }
}

const videoId = /^[A-Za-z0-9_-]{6,}$/;

function youtubeVideoId(url: URL): string | null {
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      id = url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ?? null;
    }
  }
  return id && videoId.test(id) ? id : null;
}

// "90", "90s", "1m30s", "1h2m3s" → segundos.
export function parseStartSeconds(raw: string | null): number | null {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    return n > 0 ? n : null;
  }
  const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return null;
  const total = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return total > 0 ? total : null;
}

// URL que vai no iframe. YouTube vira o player /embed/ (o link normal proíbe
// ser embutido); os demais sites usam a própria URL. null = YouTube sem vídeo.
export function embedUrl(url: string, provider: Provider): string | null {
  if (provider !== "youtube") return url;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const id = youtubeVideoId(parsed);
  if (!id) return null;

  const start = parseStartSeconds(parsed.searchParams.get("t") ?? parsed.searchParams.get("start"));
  return `https://www.youtube.com/embed/${id}${start ? `?start=${start}` : ""}`;
}

// Modo final e endereço do iframe. YouTube sem vídeo (canal, playlist) é
// tratado como um site qualquer: confere antes e usa a URL original.
export function siteTarget(url: string, provider: Provider): { mode: OpenMode; src: string } {
  const mode = openMode(provider);
  if (mode === "check" && isWindowHost(url)) return { mode: "window", src: url };
  if (mode !== "embed") return { mode, src: url };
  const src = embedUrl(url, provider);
  return src ? { mode, src } : { mode: "check", src: url };
}
