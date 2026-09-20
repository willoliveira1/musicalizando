import { api } from "./client";

// Abre o diálogo de salvar do Windows; path vazio = o usuário cancelou.
export async function saveTextFile(suggestedName: string, content: string): Promise<string> {
  const res = await api.post<{ path: string }>("/desktop/save-text", { suggestedName, content });
  return res.path;
}
