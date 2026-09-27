import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChordInstrument } from "../lib/chords/instruments";
import { api } from "./client";

export type ChordShape = {
  id: number;
  frets: number[]; // casas absolutas, índice 0 = 6ª corda; -1 = abafada, 0 = solta
  fingers: number[];
  barres: number[];
  isCustom: boolean;
  isFavorite: boolean;
  isHidden: boolean;
};

export type Chord = {
  id: number;
  instrument: ChordInstrument;
  root: string;
  suffix: string;
  name: string;
  shapes?: ChordShape[]; // ausente nos resultados da busca
};

export type ChordMeta = {
  roots: string[];
  suffixes: { suffix: string; label: string }[];
};

export function useChordMeta(instrument: ChordInstrument = "guitar") {
  return useQuery({
    queryKey: ["chords", "meta", instrument],
    queryFn: () => api.get<ChordMeta>(`/chords/meta?instrument=${instrument}`),
    staleTime: Infinity,
  });
}

// O acorde com os shapes, ou null se a combinação não existir.
export function useChord(
  root: string,
  suffix: string,
  includeHidden = false,
  instrument: ChordInstrument = "guitar",
) {
  return useQuery({
    queryKey: ["chords", "by-name", instrument, root, suffix, includeHidden],
    queryFn: async () => {
      const params = new URLSearchParams({ root, suffix, instrument });
      if (includeHidden) params.set("includeHidden", "1");
      const data = await api.get<{ items: Chord[] }>(`/chords?${params}`);
      return data.items[0] ?? null;
    },
    // Mantém o acorde anterior na tela enquanto o novo carrega (sem piscar).
    placeholderData: keepPreviousData,
  });
}

export function useChordSearch(q: string, instrument: ChordInstrument = "guitar") {
  const query = q.trim();
  return useQuery({
    queryKey: ["chords", "search", instrument, query],
    queryFn: async () => {
      const data = await api.get<{ items: Chord[] }>(
        `/chords?q=${encodeURIComponent(query)}&instrument=${instrument}`,
      );
      return data.items;
    },
    enabled: query.length >= 1,
  });
}

export type ShapeInput = {
  root: string;
  suffix: string;
  frets: number[];
  fingers: number[];
  barres: number[];
};

// Depois de mexer nos shapes, tudo o que lista acordes precisa ser relido.
function useChordMutation<TVars, TData>(fn: (vars: TVars) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["chords"] }),
  });
}

export function useCreateShape() {
  return useChordMutation((input: ShapeInput) => api.post<Chord>("/chord-shapes", input));
}

export function useUpdateShape() {
  return useChordMutation(({ id, input }: { id: number; input: ShapeInput }) =>
    api.put<Chord>(`/chord-shapes/${id}`, input),
  );
}

export function useDeleteShape() {
  return useChordMutation((id: number) => api.del(`/chord-shapes/${id}`));
}

export function useSetFavorite() {
  return useChordMutation(({ id, isFavorite }: { id: number; isFavorite: boolean }) =>
    api.patch<ChordShape>(`/chord-shapes/${id}/favorite`, { isFavorite }),
  );
}

export function useSetHidden() {
  return useChordMutation(({ id, isHidden }: { id: number; isHidden: boolean }) =>
    api.patch<Chord>(`/chord-shapes/${id}/hidden`, { isHidden }),
  );
}

// Volta o acorde inteiro às formas originais do dicionário.
export function useRestoreChord() {
  return useChordMutation((chordId: number) => api.post<Chord>(`/chords/${chordId}/restore`));
}

export function useFavorites(enabled: boolean, instrument: ChordInstrument = "guitar") {
  return useQuery({
    queryKey: ["chords", "favorites", instrument],
    queryFn: async () => (await api.get<{ items: Chord[] }>(`/chords/favorites?instrument=${instrument}`)).items,
    enabled,
  });
}
