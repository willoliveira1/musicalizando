import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

// Canais DevTools: wsUrl é o da própria tela (remendo de cookies) e
// browserWsUrl é o do navegador, por onde o tema escuro alcança também as
// janelas coladas. Vazios = sem depuração (navegador comum dos testes).
export type Devtools = { wsUrl: string; browserWsUrl: string };

export function useDevtools() {
  return useQuery({
    queryKey: ["webview"],
    queryFn: () => api.get<Devtools>("/webview"),
    staleTime: Infinity,
    retry: false,
  });
}
