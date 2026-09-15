import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export type BackupStatus = {
  dir: string;
  lastAt: string;
  lastFile: string;
  lastError: string;
  intervalMinutes: number;
  keep: number;
};

export type BackupFile = {
  name: string;
  sizeBytes: number;
  createdAt: string;
};

export function useBackupStatus() {
  return useQuery({
    queryKey: ["backup", "status"],
    queryFn: () => api.get<BackupStatus>("/backup"),
  });
}

export function useBackupFiles() {
  return useQuery({
    queryKey: ["backup", "files"],
    queryFn: () => api.get<{ items: BackupFile[] }>("/backup/files"),
  });
}

function useInvalidateBackup() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["backup", "status"] });
    queryClient.invalidateQueries({ queryKey: ["backup", "files"] });
  };
}

export function useChooseBackupDir() {
  const invalidate = useInvalidateBackup();
  return useMutation({
    mutationFn: () => api.post<BackupStatus>("/backup/choose-dir"),
    onSuccess: invalidate,
  });
}

export function useRunBackup() {
  const invalidate = useInvalidateBackup();
  return useMutation({
    mutationFn: () => api.post<BackupStatus>("/backup/run"),
    onSuccess: invalidate,
    onError: invalidate,
  });
}

export function useRestoreBackup() {
  return useMutation({
    mutationFn: (name: string) => api.post<{ restartRequired: boolean }>("/backup/restore", { name }),
  });
}

export function restartApp() {
  return api.post<void>("/desktop/restart");
}
