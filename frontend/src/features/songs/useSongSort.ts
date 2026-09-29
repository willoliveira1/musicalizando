import { useStoredChoice } from "../../components/useStoredChoice";
import {
  decodeSort,
  encodeSort,
  SONG_SORT_VALUES,
  type SongSort,
  type SongSortValue,
} from "../../lib/songs/sorting";

const KEY = "songs.sort";

// A ordenação escolhida na lista do Repertório, guardada nesta máquina
// (Etapa 24). A gaveta usa a mesma, para as duas listas concordarem.
export function useSongSort(): [SongSort, (sort: SongSort) => void] {
  const [value, choose] = useStoredChoice<SongSortValue>(KEY, "artist:asc", SONG_SORT_VALUES);
  return [decodeSort(value), (sort: SongSort) => choose(encodeSort(sort))];
}
