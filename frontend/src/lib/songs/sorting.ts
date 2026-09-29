// Ordenação do Repertório pelos cabeçalhos da tabela (Etapa 16).

export type SongSortColumn = "title" | "artist" | "status" | "genre";
export type SortDir = "asc" | "desc";
export type SongSort = { column: SongSortColumn; dir: SortDir };

export const defaultSongSort: SongSort = { column: "artist", dir: "asc" };

// Clicar numa coluna nova ordena crescente; clicar de novo na mesma inverte.
export function nextSongSort(current: SongSort, column: SongSortColumn): SongSort {
  if (current.column !== column) return { column, dir: "asc" };
  return { column, dir: current.dir === "asc" ? "desc" : "asc" };
}

// A ordenação é guardada no navegador como texto ("artist:asc"), para caber
// numa escolha simples (Etapa 24). Valor estranho volta ao padrão.
export const SONG_SORT_VALUES = [
  "title:asc",
  "title:desc",
  "artist:asc",
  "artist:desc",
  "status:asc",
  "status:desc",
  "genre:asc",
  "genre:desc",
] as const;

export type SongSortValue = (typeof SONG_SORT_VALUES)[number];

export function encodeSort(sort: SongSort): SongSortValue {
  return `${sort.column}:${sort.dir}` as SongSortValue;
}

export function decodeSort(value: string): SongSort {
  const [column, dir] = value.split(":");
  if (!SONG_SORT_VALUES.includes(value as SongSortValue)) return defaultSongSort;
  return { column: column as SongSortColumn, dir: dir as SortDir };
}

// aria-sort do <th>: é assim que o leitor de tela (e o teste) enxerga a
// ordenação.
export function ariaSort(current: SongSort, column: SongSortColumn): "ascending" | "descending" | "none" {
  if (current.column !== column) return "none";
  return current.dir === "asc" ? "ascending" : "descending";
}
