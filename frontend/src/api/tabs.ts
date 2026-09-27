import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TabDocument } from "../lib/tab/model";
import { api } from "./client";

import type { Instrument } from "../lib/music/tunings";

export type TabListItem = {
  id: number;
  title: string;
  instrument: Instrument;
  tuningName: string;
  bpm: number;
  updatedAt: string;
};

export type Tab = {
  id: number;
  title: string;
  instrument: Instrument;
  tuning: string[]; // índice 0 = corda de número mais alto
  tuningName: string;
  bpm: number;
  content: TabDocument;
  createdAt: string;
  updatedAt: string;
};

export type TabInput = {
  instrument?: Instrument;
  title: string;
  tuning: string[];
  tuningName: string;
  bpm: number;
  content: TabDocument;
};

export function useTabs() {
  return useQuery({
    queryKey: ["tabs"],
    queryFn: async () => (await api.get<{ items: TabListItem[] }>("/tabs")).items,
  });
}

export function useTab(id: number) {
  return useQuery({
    queryKey: ["tabs", id],
    queryFn: () => api.get<Tab>(`/tabs/${id}`),
    enabled: Number.isFinite(id) && id > 0,
    staleTime: Infinity, // o editor é dono do conteúdo enquanto está aberto
  });
}

export function useCreateTab() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TabInput) => api.post<Tab>("/tabs", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tabs"] }),
  });
}

export function useUpdateTab() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: TabInput }) => api.put<Tab>(`/tabs/${id}`, input),
    onSuccess: (tab) => {
      queryClient.setQueryData(["tabs", tab.id], tab);
      queryClient.invalidateQueries({ queryKey: ["tabs"], exact: true });
    },
  });
}

export function useDeleteTab() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.del(`/tabs/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tabs"] }),
  });
}
