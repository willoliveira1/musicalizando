import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

export type Health = {
  status: string;
  version: string;
  time: string;
  dataDir: string; // pasta de dados do app (mostrada em Sobre)
};

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => api.get<Health>("/health"),
    refetchInterval: 30000,
  });
}
