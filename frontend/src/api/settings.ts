import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Spelling } from "../lib/chords/spelling";
import type { CifraClubVersion } from "../lib/sites/cookiePatch";
import type { DarkTheme } from "../lib/sites/darkTheme";
import { api } from "./client";

export type TabLimits = {
  maxOpen: number | null; // null = sem limite
  maxLoaded: number;
};

export function useTabLimits() {
  return useQuery({
    queryKey: ["settings", "tabs"],
    queryFn: () => api.get<TabLimits>("/settings/tabs"),
  });
}

export function useUpdateTabLimits() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (limits: TabLimits) => api.put<TabLimits>("/settings/tabs", limits),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", "tabs"] }),
  });
}

export type ChordSpellingSetting = { spelling: Spelling };

export function useChordSpelling() {
  return useQuery({
    queryKey: ["settings", "chords"],
    queryFn: () => api.get<ChordSpellingSetting>("/settings/chords"),
    staleTime: Infinity,
  });
}

export function useUpdateChordSpelling() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (spelling: Spelling) => api.put<ChordSpellingSetting>("/settings/chords", { spelling }),
    onSuccess: (data) => queryClient.setQueryData(["settings", "chords"], data),
  });
}

export type SiteSettings = { cifraClubVersion: CifraClubVersion; darkTheme: DarkTheme };

export function useSiteSettings() {
  return useQuery({
    queryKey: ["settings", "sites"],
    queryFn: () => api.get<SiteSettings>("/settings/sites"),
    staleTime: Infinity,
  });
}

export function useUpdateSiteSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sites: SiteSettings) => api.put<SiteSettings>("/settings/sites", sites),
    onSuccess: (data) => queryClient.setQueryData(["settings", "sites"], data),
  });
}
