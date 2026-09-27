import { test, expect } from "./fixtures";

// Nos testes de interface o áudio é de mentira: ele só registra qual som foi
// pedido. Aqui a prova é que o arquivo do baixo está mesmo empacotado no app e
// carrega (são 2 MB que precisam existir dentro do .exe, sem internet).
test("a tablatura de baixo carrega o som de baixo empacotado", async ({ app }) => {
  const criada = await app.api<{ id: number }>("POST", "/tabs", {
    title: "Linha de baixo",
    instrument: "bass",
    tuning: ["E1", "A1", "D2", "G2"],
    tuningName: "bass-standard",
    bpm: 90,
    content: {
      version: 1,
      staveWidth: 60,
      staves: [{ columns: [["3", "", "", ""], ["", "5", "", ""]] }],
    },
  });
  expect(criada.status).toBe(201);

  await app.page.goto(`http://wails.localhost/#/tabs/${criada.body.id}`);
  await expect(app.page.getByRole("button", { name: "Tocar", exact: true })).toBeVisible();

  await app.page.getByRole("button", { name: "Tocar", exact: true }).click();

  // O log do app diz qual som foi carregado.
  await expect
    .poll(() => app.readLog(), { timeout: 30_000 })
    .toContain("electric_bass_finger");
  expect(app.readLog()).not.toContain("audio.load_failed");
});
