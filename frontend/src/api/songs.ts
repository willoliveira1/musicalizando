import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SongSort } from "../lib/songs/sorting";
import { api } from "./client";

export type SongStatus = "none" | "want_to_learn" | "learning" | "learned";
export type Provider = "cifraclub" | "songsterr" | "ultimateguitar" | "youtube" | "other";

export type SongLink = {
  id: number;
  url: string;
  provider: Provider;
};

export type Song = {
  id: number;
  title: string;
  artist: string;
  status: SongStatus;
  genre: string; // "" = sem estilo
  notes: string;
  links: SongLink[];
  createdAt: string;
  updatedAt: string;
};

export type SongInput = {
  title: string;
  artist: string;
  status: SongStatus | "";
  genre: string;
  notes: string;
  links: { url: string }[];
};

export type SongFilters = {
  q: string;
  status: SongStatus | "";
  sort: SongSort;
};

function toQuery(filters: SongFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  params.set("sort", filters.sort.column);
  params.set("dir", filters.sort.dir);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function useSongs(filters: SongFilters) {
  return useQuery({
    queryKey: ["songs", filters],
    queryFn: () => api.get<{ items: Song[] }>(`/songs${toQuery(filters)}`),
  });
}

function useInvalidateSongs() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["songs"] });
}

// merged = os links entraram numa música que já existia, em vez de uma música
// nova ter nascido (Etapa 27). Quem decide é o backend, pelo status.
export type CreateSongResult = { song: Song; merged: boolean };

export function useCreateSong() {
  const invalidate = useInvalidateSongs();
  return useMutation<CreateSongResult, unknown, SongInput>({
    mutationFn: async (input: SongInput) => {
      const { data, status } = await api.postWithStatus<Song>("/songs", input);
      return { song: data, merged: status === 200 };
    },
    onSuccess: invalidate,
  });
}

export function useUpdateSong() {
  const invalidate = useInvalidateSongs();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: SongInput }) => api.put<Song>(`/songs/${id}`, input),
    onSuccess: invalidate,
  });
}

export function useDeleteSong() {
  const invalidate = useInvalidateSongs();
  return useMutation({
    mutationFn: (id: number) => api.del(`/songs/${id}`),
    onSuccess: invalidate,
  });
}

export type LinkInfo = {
  provider: Provider;
  title: string;
  artist: string;
};

export function fetchLinkInfo(url: string) {
  return api.get<LinkInfo>(`/link-info?url=${encodeURIComponent(url)}`);
}

// Os status e a ordem do aprendizado vêm do backend (fonte única). A tela só
// escolhe o texto e a cor de cada um (labels.ts).
export function useSongStatuses() {
  return useQuery({
    queryKey: ["songs", "statuses"],
    queryFn: () => api.get<{ items: SongStatus[] }>("/songs/statuses"),
    staleTime: Infinity,
  });
}

// Estilos já usados, para sugerir no formulário e no menu da lista.
export function useSongGenres() {
  return useQuery({
    queryKey: ["songs", "genres"],
    queryFn: () => api.get<{ items: string[] }>("/songs/genres"),
  });
}

// Atalho da lista: troca só o estilo musical.
export function useUpdateSongGenre() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, genre }: { id: number; genre: string }) => api.patch<Song>(`/songs/${id}/genre`, { genre }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["songs"] }),
  });
}

// Atalho da lista: troca só o status, sem abrir a edição completa.
export function useUpdateSongStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: SongStatus }) =>
      api.patch<Song>(`/songs/${id}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["songs"] }),
  });
}
