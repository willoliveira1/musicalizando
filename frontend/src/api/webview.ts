import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

// Canal DevTools da própria tela: wsUrl vazio = sem depuração (navegador
// comum dos testes), e aí os sites embutidos ficam sem cookies.
export type Devtools = { wsUrl: string };

export function useDevtools() {
  return useQuery({
    queryKey: ["webview"],
    queryFn: () => api.get<Devtools>("/webview"),
    staleTime: Infinity,
    retry: false,
  });
}
