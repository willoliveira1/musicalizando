// Data/hora local em pt-BR. timeZone só é passado nos testes (senão usa o do sistema).
export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(new Date(iso));
}

// bytes / 1024 com até 1 casa decimal em pt-BR + " KB"
export function formatKB(bytes: number): string {
  const kb = bytes / 1024;
  return `${kb.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB`;
}
