import type { TabLimits } from "../../api/settings";

export type TabLimitsForm = { maxOpen: number | ""; unlimited: boolean; maxLoaded: number | "" };

export type TabLimitsErrors = { maxOpen?: string; maxLoaded?: string };

export const MAX_OPEN_LIMIT = 100;
export const MAX_LOADED_LIMIT = 20;

const inRange = (value: number | "", min: number, max: number): value is number =>
  value !== "" && Number.isInteger(value) && value >= min && value <= max;

export function fromTabLimits(limits: TabLimits, previousMaxOpen: number | "" = 10): TabLimitsForm {
  return {
    maxOpen: limits.maxOpen ?? previousMaxOpen,
    unlimited: limits.maxOpen === null,
    maxLoaded: limits.maxLoaded,
  };
}

// Erros por campo, com as mesmas regras do backend (5.1).
export function validateTabLimits(form: TabLimitsForm): TabLimitsErrors {
  const errors: TabLimitsErrors = {};
  if (!form.unlimited && !inRange(form.maxOpen, 1, MAX_OPEN_LIMIT)) {
    errors.maxOpen = `Informe um número inteiro de 1 a ${MAX_OPEN_LIMIT}`;
  }
  if (!inRange(form.maxLoaded, 1, MAX_LOADED_LIMIT)) {
    errors.maxLoaded = `Informe um número inteiro de 1 a ${MAX_LOADED_LIMIT}`;
  } else if (!form.unlimited && errors.maxOpen === undefined && form.maxLoaded > (form.maxOpen as number)) {
    errors.maxLoaded = "Não pode ser maior que o máximo de abas abertas";
  }
  return errors;
}

// Formulário válido → corpo do PUT (unlimited → maxOpen: null).
export function toTabLimits(form: TabLimitsForm): TabLimits {
  return {
    maxOpen: form.unlimited ? null : (form.maxOpen as number),
    maxLoaded: form.maxLoaded as number,
  };
}

// Ao baixar "abertas" abaixo de "carregadas", "carregadas" desce junto.
export function adjustLoaded(form: TabLimitsForm): TabLimitsForm {
  if (
    !form.unlimited &&
    inRange(form.maxOpen, 1, MAX_OPEN_LIMIT) &&
    form.maxLoaded !== "" &&
    form.maxLoaded > form.maxOpen
  ) {
    return { ...form, maxLoaded: form.maxOpen };
  }
  return form;
}

// true se o formulário (válido) é igual ao que está salvo.
export function sameAsSaved(form: TabLimitsForm, saved: TabLimits): boolean {
  const next = toTabLimits(form);
  return next.maxOpen === saved.maxOpen && next.maxLoaded === saved.maxLoaded;
}
