import { test, expect } from "./fixtures";

const CIFRA = "https://www.cifraclub.com.br/oasis/wonderwall/";

test("no app de verdade, os eventos da tela vão para o log junto com os do Go", async ({ app }) => {
  const res = await app.api("POST", "/songs", {
    title: "Wonderwall",
    artist: "Oasis",
    status: "learning",
    notes: "",
    links: [{ url: CIFRA }],
  });
  expect(res.status).toBe(201);
  await app.page.reload();
  await app.page.locator("table tbody tr").filter({ hasText: "Wonderwall" }).getByRole("button", { name: "Cifra Club" }).click();

  await expect.poll(() => app.readLog()).toMatch(/msg=tab\.open run=\S+ source=front .*provider=cifraclub/);

  const log = app.readLog();
  const frontRun = log.match(/msg=tab\.open run=(\S+) source=front/)![1];
  expect(log).toMatch(new RegExp(`msg=api run=${frontRun} method=POST path=/api/songs`));
});
