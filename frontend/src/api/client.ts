import { log } from "../log";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

type ErrorBody = {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
};

// Só falhas do backend (500) ou sem resposta: 4xx é validação normal.
function logFailure(method: string, path: string, status: number, code: string) {
  log.error("api.failed", { method, path, status, code });
}

// Alguns endpoints dizem pelo status o que fizeram: POST /songs responde 201
// quando a música nasceu e 200 quando os links entraram numa que já existia
// (Etapa 27). Para esses, o status vem junto com o corpo.
export async function requestWithStatus<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ data: T; status: number }> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    logFailure(method, path, 0, "network");
    throw new ApiError(0, "network", "Não foi possível falar com o backend");
  }

  if (res.status === 204) {
    return { data: undefined as T, status: res.status };
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new ApiError(0, "network", "Não foi possível falar com o backend");
  }

  if (!res.ok) {
    const errorBody = data as ErrorBody;
    if (res.status >= 500) {
      logFailure(method, path, res.status, errorBody.error?.code ?? "");
    }
    throw new ApiError(res.status, errorBody.error.code, errorBody.error.message, errorBody.error.fields);
  }

  return { data: data as T, status: res.status };
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  return (await requestWithStatus<T>(method, path, body)).data;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  postWithStatus: <T>(path: string, body?: unknown) => requestWithStatus<T>("POST", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  del: (path: string) => request<void>("DELETE", path),
};
