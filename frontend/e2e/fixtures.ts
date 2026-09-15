import { test as base, expect } from "@playwright/test";

export const TEST_SERVER = "http://127.0.0.1:4010";

// Zera o banco antes de cada teste (fixture automática).
export const test = base.extend<{ resetDb: void }>({
  resetDb: [
    async ({ request }, use) => {
      const res = await request.post(`${TEST_SERVER}/__test/reset`);
      expect(res.status()).toBe(204);
      await use();
    },
    { auto: true },
  ],
});

export { expect };
