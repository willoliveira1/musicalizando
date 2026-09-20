import { test, expect } from "./fixtures";

// No app de verdade, a migration e o carregamento do chords-db rodam ao abrir.
test("o dicionário de acordes abre no app de verdade", async ({ app }) => {
  await app.page.getByRole("link", { name: "Acordes" }).click();
  await expect(app.page.getByRole("heading", { name: "C", exact: true, level: 3 })).toBeVisible();
  await expect(app.page.getByRole("img", { name: "C" }).first()).toHaveAttribute("data-frets", "-1,3,2,0,1,0");
});
