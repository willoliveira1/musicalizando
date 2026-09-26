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

// aria-sort do <th>: é assim que o leitor de tela (e o teste) enxerga a
// ordenação.
export function ariaSort(current: SongSort, column: SongSortColumn): "ascending" | "descending" | "none" {
  if (current.column !== column) return "none";
  return current.dir === "asc" ? "ascending" : "descending";
}
