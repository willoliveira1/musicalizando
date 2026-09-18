import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
