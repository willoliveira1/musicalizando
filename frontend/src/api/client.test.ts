import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, request } from "./client";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("request", () => {
  it("GET com 200 devolve o JSON e chama a URL /api/...", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await request<{ ok: boolean }>("GET", "/songs");

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/songs",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("POST envia o corpo em JSON com Content-Type application/json", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { id: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    await api.post("/songs", { title: "Foo" });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/songs",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ title: "Foo" }),
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  it("204 devolve undefined", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    const result = await api.del("/songs/1");

    expect(result).toBeUndefined();
  });

  it("422 com corpo de erro lança ApiError com status, code, message e fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(422, {
          error: { code: "validation", message: "Verifique os campos destacados", fields: { title: "obrigatório" } },
        }),
      ),
    );

    await expect(api.post("/songs", {})).rejects.toMatchObject({
      status: 422,
      code: "validation",
      message: "Verifique os campos destacados",
      fields: { title: "obrigatório" },
    });
    await expect(api.post("/songs", {})).rejects.toBeInstanceOf(ApiError);
  });

  it("500 com corpo não-JSON lança ApiError status 0 code network", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<html>erro</html>", { status: 500 })),
    );

    await expect(api.get("/songs")).rejects.toMatchObject({ status: 0, code: "network" });
  });

  it("fetch rejeitado lança ApiError status 0 code network", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    await expect(api.get("/songs")).rejects.toMatchObject({ status: 0, code: "network" });
  });
});
