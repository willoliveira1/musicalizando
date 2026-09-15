import {
  IconBrandYoutube,
  IconFileMusic,
  IconGuitarPick,
  IconLink,
  IconMusic,
} from "@tabler/icons-react";
import type { Provider, SongStatus } from "../../api/songs";

export const statusLabels: Record<SongStatus, { text: string; color: string }> = {
  want_to_learn: { text: "Quero aprender", color: "gray" },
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
