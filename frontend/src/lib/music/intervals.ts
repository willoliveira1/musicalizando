const BASE_INTERVALS = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"];

// Nome do intervalo de uma nota que está `semitones` acima da tônica, levando
// em conta o tipo do acorde (num acorde com 9, o 2 é chamado de 9).
export function intervalName(semitones: number, suffix: string): string {
  const s = ((semitones % 12) + 12) % 12;
  const has = (text: string) => suffix.includes(text);

  switch (s) {
    case 1:
      if (has("b9")) return "b9";
      break;
    case 2:
      if (!has("sus2") && (has("9") || has("11") || has("13"))) return "9";
      break;
    case 3:
      if (has("#9")) return "#9";
      break;
    case 5:
      if (has("11")) return "11";
      break;
    case 6:
      if (has("#11")) return "#11";
      break;
    case 8:
      if (has("aug") || has("#5")) return "#5";
      break;
    case 9:
      if (suffix.startsWith("dim7")) return "bb7";
      if (has("13")) return "13";
      break;
  }
  return BASE_INTERVALS[s];
}
