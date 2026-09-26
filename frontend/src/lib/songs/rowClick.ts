// No Repertório, clicar em qualquer ponto da linha abre a música — menos nos
// controles, que continuam com a função deles (status, estilo, links, editar,
// excluir). Esta decisão é pura: a tela só monta o caminho do clique.

export type ClickedNode = { tag: string; role?: string | null };

const TAGS_DE_CONTROLE = ["button", "a", "input", "select", "textarea", "label"];

// role="img" (a bolinha de status da gaveta) fica de fora de propósito: é
// enfeite, e clicar nela deve abrir a música como no resto da linha.
const PAPEIS_DE_CONTROLE = ["button", "link", "menuitem", "menuitemradio", "checkbox", "switch", "tab", "textbox"];

function ehControle({ tag, role }: ClickedNode): boolean {
  if (TAGS_DE_CONTROLE.includes(tag.toLowerCase())) return true;
  return role != null && PAPEIS_DE_CONTROLE.includes(role.toLowerCase());
}

// path vai do elemento clicado até a linha (sem incluí-la).
export function clickOpensSong(path: ClickedNode[]): boolean {
  return !path.some(ehControle);
}
