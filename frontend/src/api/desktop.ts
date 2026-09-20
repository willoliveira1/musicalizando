import { api } from "./client";

export function openUrl(url: string) {
  return api.post<void>("/desktop/open-url", { url });
}

// Abre no Explorer a pasta de dados do app.
export function openDataDir() {
  return api.post<void>("/desktop/open-data-dir");
}
