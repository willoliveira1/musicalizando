import { api } from "./client";

export function openUrl(url: string) {
  return api.post<void>("/desktop/open-url", { url });
}
