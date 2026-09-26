import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

// As novidades de cada versão, como estão escritas no CHANGELOG.md embutido
// no app (o backend é quem lê o arquivo; aqui não há cópia da lista).
export type Release = {
  version: string;
  date: string;
  changes: string[];
};

export function useChangelog() {
  return useQuery({
    queryKey: ["changelog"],
    queryFn: () => api.get<{ items: Release[] }>("/changelog"),
    staleTime: Infinity,
  });
}
