// Preenche só os campos vazios (após trim); nunca sobrescreve o que o
// usuário já digitou.
export function applyLinkInfo(
  current: { title: string; artist: string },
  info: { title: string; artist: string },
): { title: string; artist: string } {
  return {
    title: current.title.trim() === "" ? info.title : current.title,
    artist: current.artist.trim() === "" ? info.artist : current.artist,
  };
}

// URL http/https com host (mesma regra do backend). Decide se vale chamar
// fetchLinkInfo.
export function isHttpUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (url.protocol === "http:" || url.protocol === "https:") && url.host !== "";
}

export type SongFormErrors = {
  title?: string;
  artist?: string;
  status?: string;
  genre?: string;
  notes?: string;
  links?: string;
  linkUrls: Record<number, string>;
};

// ApiError.fields → erros do formulário; "links.N.url" vai para linkUrls[N].
export function mapSongErrors(fields?: Record<string, string>): SongFormErrors {
  const result: SongFormErrors = { linkUrls: {} };
  if (!fields) return result;

  const linkFieldRe = /^links\.(\d+)\.url$/;

  for (const [key, message] of Object.entries(fields)) {
    const match = key.match(linkFieldRe);
    if (match) {
      result.linkUrls[Number(match[1])] = message;
      continue;
    }
    if (key === "title" || key === "artist" || key === "status" || key === "genre" || key === "notes" || key === "links") {
      result[key] = message;
    }
  }

  return result;
}
