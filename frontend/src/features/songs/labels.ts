import {
  IconBrandYoutube,
  IconFileMusic,
  IconGuitarPick,
  IconLink,
  IconMusic,
} from "@tabler/icons-react";
import type { Provider, SongStatus } from "../../api/songs";

export const statusLabels: Record<SongStatus, { text: string; color: string }> = {
  // "Sem status" é o estado das músicas importadas em lote, até você decidir.
  none: { text: "Sem status", color: "gray" },
  want_to_learn: { text: "Quero aprender", color: "blue" },
  learning: { text: "Aprendendo", color: "yellow" },
  learned: { text: "Aprendida", color: "green" },
};

export const providerLabels: Record<Provider, { text: string; icon: typeof IconMusic }> = {
  cifraclub: { text: "Cifra Club", icon: IconMusic },
  songsterr: { text: "Songsterr", icon: IconFileMusic },
  ultimateguitar: { text: "Ultimate Guitar", icon: IconGuitarPick },
  youtube: { text: "YouTube", icon: IconBrandYoutube },
  other: { text: "Link", icon: IconLink },
};
