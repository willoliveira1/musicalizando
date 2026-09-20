// Caracteres que o Windows não aceita em nome de arquivo (inclui os de
// controle, que podem vir de um texto colado).
const FORBIDDEN = /[<>:"/\\|?*]|[\x00-\x1f]/g;

// Nome sugerido no diálogo de salvar.
export function exportFileName(title: string): string {
  const clean = title.replace(FORBIDDEN, "-").trim();
  return `${clean === "" ? "tablatura" : clean}.txt`;
}
