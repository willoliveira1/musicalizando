import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import type { Release } from "./changelog";

// Atualização pelo GitHub (Etapa 31). O backend verifica sozinho ao abrir;
// a tela lê o resultado e pode pedir de novo.
export type UpdateStatus = {
  status: "checking" | "current" | "available" | "error";
  current: string;
  latest?: string;
  mode?: "patch" | "full"; // patch = só a diferença; full = o .exe inteiro (exceção)
  downloadSize?: number;
  releases?: Release[]; // novidades das versões puladas, da mais nova para a mais velha
  message?: string;
  canApply: boolean; // falso no modo de desenvolvimento
};

const KEY = ["update"];

export function useUpdateStatus() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api.get<UpdateStatus>("/update"),
    // Enquanto a verificação da abertura não termina, pergunta de novo.
    refetchInterval: (query) => (query.state.data?.status === "checking" ? 2000 : false),
  });
}

export function useCheckUpdate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<UpdateStatus>("/update/check"),
    onSuccess: (data) => queryClient.setQueryData(KEY, data),
  });
}

export function useApplyUpdate() {
  return useMutation({
    mutationFn: () => api.post<{ status: "restarting" }>("/update/apply"),
  });
}
