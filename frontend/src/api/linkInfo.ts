import { useQuery } from "@tanstack/react-query";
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
