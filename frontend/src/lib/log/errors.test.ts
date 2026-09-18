import { describe, expect, it } from "vitest";
import { errorFields } from "./errors";

describe("errorFields", () => {
  it("Error traz mensagem e pilha", () => {
    const fields = errorFields(new Error("falhou"));
    expect(fields.message).toBe("falhou");
    expect(fields.stack).toContain("falhou");
  });

  it("texto vira a mensagem", () => {
    expect(errorFields("deu ruim")).toEqual({ message: "deu ruim", stack: "" });
  });

  it("objeto vira JSON", () => {
    expect(errorFields({ code: 42 })).toEqual({ message: '{"code":42}', stack: "" });
  });

  it("undefined vira texto", () => {
    expect(errorFields(undefined)).toEqual({ message: "undefined", stack: "" });
  });
});
