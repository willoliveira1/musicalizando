import { test as base, expect } from "@playwright/test";
import fs from "node:fs";

export const TEST_SERVER = "http://127.0.0.1:4010";

export type ServerLog = {
  // Linhas do log do testserver (inclui as da tela, source=front) desde o início do teste.
  read: () => string;
};

function readFrom(file: string, offset: number): string {
  if (!fs.existsSync(file)) return "";
  const size = fs.statSync(file).size;
  if (size <= offset) return "";
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    return buf.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}

export const test = base.extend<{ resetDb: void; serverLog: ServerLog }>({
  // Zera o banco antes de cada teste (fixture automática).
  resetDb: [
    async ({ request }, use) => {
      const res = await request.post(`${TEST_SERVER}/__test/reset`);
      expect(res.status()).toBe(204);
      await use();
    },
    { auto: true },
  ],
  // Guarda onde o log estava antes do teste; se o teste falhar, anexa o
  // trecho do log daquele teste ao resultado (app.log).
  serverLog: [
    async ({ request }, use, testInfo) => {
      const res = await request.get(`${TEST_SERVER}/__test/log-offset`);
      const { file, offset } = (await res.json()) as { file: string; offset: number };
      await use({ read: () => readFrom(file, offset) });
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach("app.log", { body: readFrom(file, offset), contentType: "text/plain" });
      }
    },
    { auto: true },
  ],
});

export { expect };
