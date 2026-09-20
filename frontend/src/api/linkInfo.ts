import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "./client";

export type Embeddable = {
  embeddable: boolean;
  checked: boolean; // false = o backend não conseguiu conferir
  reason: "x-frame-options" | "frame-ancestors" | "";
};

export function checkEmbeddable(url: string) {
  return api.get<Embeddable>(`/link-info/embeddable?url=${encodeURIComponent(url)}`);
}

export function useEmbeddable(url: string, enabled: boolean) {
  return useQuery({
    queryKey: ["embeddable", url],
    queryFn: () => checkEmbeddable(url),
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
}

// Confere vários sites de uma vez (a lista de abas muda de tamanho, então não
// dá para chamar o hook de um em um).
export function useEmbeddableMany(urls: string[]) {
  const results = useQueries({
    queries: urls.map((url) => ({
      queryKey: ["embeddable", url],
      queryFn: () => checkEmbeddable(url),
      staleTime: Infinity,
      gcTime: Infinity,
      retry: false,
    })),
  });

  const blocked = new Set<string>();
  const pending = new Set<string>();
  urls.forEach((url, i) => {
    const result = results[i];
    if (result.isPending) pending.add(url);
    if (result.data?.embeddable === false) blocked.add(url);
  });
  return { blocked, pending };
}
