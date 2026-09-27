import { IconFileMusic, IconGuitarPick, IconMusic, IconSettings } from "@tabler/icons-react";
import type { SidebarId } from "../lib/sidebar/order";

// Cada tela configurável do menu: o backend só conhece os identificadores; o
// nome, o caminho e o ícone são da tela (Etapa 21).
export const navScreens: Record<SidebarId, { label: string; path: string; icon: typeof IconMusic }> = {
  repertoire: { label: "Repertório", path: "/", icon: IconMusic },
  chords: { label: "Acordes", path: "/acordes", icon: IconGuitarPick },
  tabs: { label: "Tablaturas", path: "/tabs", icon: IconFileMusic },
};

// Fixo no fim do menu: não se esconde nem se arrasta, porque é por ele que se
// desfaz qualquer escolha.
export const settingsScreen = { label: "Configurações", path: "/configuracoes", icon: IconSettings };
