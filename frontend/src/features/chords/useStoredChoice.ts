import { useEffect, useState } from "react";

// Escolhas de exibição que valem só nesta máquina (modo de visualização, modo
// de tocar). O localStorage pode falhar em janela restrita, daí o try/catch.
export function useStoredChoice<T extends string>(key: string, fallback: T, valid: readonly T[]) {
  const [value, setValue] = useState<T>(fallback);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved && (valid as readonly string[]).includes(saved)) {
        setValue(saved as T);
      }
    } catch {
      // sem localStorage: fica no padrão
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const choose = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // sem localStorage: vale só nesta sessão
    }
  };

  return [value, choose] as const;
}
