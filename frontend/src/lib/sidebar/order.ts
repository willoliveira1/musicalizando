// Ordem e visibilidade do menu lateral (Etapa 21). "Configurações" não entra
// aqui: é fixo no fim, e é por ele que se desfaz qualquer escolha.

export type SidebarId = "repertoire" | "chords" | "tabs";

export type SidebarItem = {
  id: SidebarId;
  hidden: boolean;
};

// Ordem padrão, usada enquanto a preferência não chegou do backend.
export const defaultSidebarItems: SidebarItem[] = [
  { id: "repertoire", hidden: false },
  { id: "chords", hidden: false },
  { id: "tabs", hidden: false },
];

// O que aparece no menu, na ordem escolhida.
export function visibleItems(items: SidebarItem[]): SidebarItem[] {
  return items.filter((item) => !item.hidden);
}

// moveItem tira o item da posição `from` e o solta em `to`. Índice fora da
// lista devolve a lista como está — arrastar para o nada não deve mexer em
// nada.
export function moveItem(items: SidebarItem[], from: number, to: number): SidebarItem[] {
  if (from === to) return items;
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) return items;

  const out = [...items];
  const [movido] = out.splice(from, 1);
  out.splice(to, 0, movido);
  return out;
}

export function toggleHidden(items: SidebarItem[], id: SidebarId): SidebarItem[] {
  return items.map((item) => (item.id === id ? { ...item, hidden: !item.hidden } : item));
}

export function isHidden(items: SidebarItem[], id: SidebarId): boolean {
  return items.find((item) => item.id === id)?.hidden ?? false;
}
