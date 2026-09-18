// Campos de log a partir de qualquer valor lançado (Error, texto ou outro).
export function errorFields(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) {
    return { message: error.message, stack: error.stack ?? "" };
  }
  if (typeof error === "string") {
    return { message: error, stack: "" };
  }
  let message: string;
  try {
    message = JSON.stringify(error) ?? String(error);
  } catch {
    message = String(error);
  }
  return { message, stack: "" };
}
