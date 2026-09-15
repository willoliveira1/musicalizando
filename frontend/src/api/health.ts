import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

export type Health = {
  status: string;
  version: string;
  time: string;
};

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => api.get<Health>("/health"),
    refetchInterval: 30000,
  });
}
