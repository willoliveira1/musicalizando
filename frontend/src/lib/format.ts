// Data/hora local em pt-BR. timeZone só é passado nos testes (senão usa o do sistema).
export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(new Date(iso));
}

// Tamanho de download: KB sem casa decimal até 1 MB; daí em diante MB com uma.
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("pt-BR")} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}

// bytes / 1024 com até 1 casa decimal em pt-BR + " KB"
export function formatKB(bytes: number): string {
  const kb = bytes / 1024;
  return `${kb.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB`;
}
