import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Spelling } from "../lib/chords/spelling";
import type { CifraClubVersion } from "../lib/sites/cookiePatch";
import type { SidebarItem } from "../lib/sidebar/order";
import type { SiteZoomMap } from "../lib/sites/zoom";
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

export type SiteZoomSettings = { items: SiteZoomMap };

export function useSiteZoom() {
  return useQuery({
    queryKey: ["settings", "site-zoom"],
    queryFn: () => api.get<SiteZoomSettings>("/settings/site-zoom"),
    staleTime: Infinity,
  });
}

export function useUpdateSiteZoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: SiteZoomMap) => api.put<SiteZoomSettings>("/settings/site-zoom", { items }),
    onSuccess: (data) => queryClient.setQueryData(["settings", "site-zoom"], data),
  });
}

export type SidebarSettings = { items: SidebarItem[] };

export function useSidebarSettings() {
  return useQuery({
    queryKey: ["settings", "sidebar"],
    queryFn: () => api.get<SidebarSettings>("/settings/sidebar"),
    staleTime: Infinity,
  });
}

export function useUpdateSidebarSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: SidebarItem[]) => api.put<SidebarSettings>("/settings/sidebar", { items }),
    onSuccess: (data) => queryClient.setQueryData(["settings", "sidebar"], data),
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
