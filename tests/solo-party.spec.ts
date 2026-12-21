import { expect, test } from "@playwright/test";

test("solo muda a ficha e move um sobrevivente diferente na mesa 3D", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const sheet = page.getByRole("complementary", { name: "Ficha do sobrevivente" });
  await expect(sheet.getByRole("tab", { name: /Nelly/ })).toBeVisible();
  await sheet.getByRole("tab", { name: /Nelly/ }).click();
  const nelly = sheet.getByRole("tabpanel", { name: "Ficha de Nelly" });
  const before = await nelly.getByText(/^Zona /).innerText();
  await page.getByRole("button", { name: "Movimento gratuito", exact: true }).click();
  await expect(nelly.getByText(/^Zona /)).not.toHaveText(before);
  await expect(page.getByRole("button", { name: "Movimento gratuito", exact: true })).toHaveCount(
    0,
  );
  await expect(sheet.getByRole("tab", { name: /Clovis/ })).toBeVisible();
});

test("configura 3+1 sem login e entrega o turno ao segundo jogador", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Configurar partida local" }).click();
  await page.getByLabel("Jogadores locais").selectOption("2");
  await page.getByLabel("Controle de Nelly").selectOption("1");
  await page.getByLabel("Controle de Ann").selectOption("2");
  await page.getByRole("button", { name: "Iniciar partida local" }).click();
  const sheet = page.getByRole("complementary", { name: "Ficha do sobrevivente" });
  await expect(sheet.getByRole("tab")).toHaveCount(4);
  await expect(sheet.getByRole("tab", { name: /Ann/ }).getByLabel("Turno ativo")).toHaveCount(0);
  await page.getByRole("button", { name: "Encerrar Turno", exact: true }).click();
  await expect(sheet.getByRole("tabpanel", { name: "Ficha de Ann" })).toBeVisible();
  await expect(sheet.getByRole("tab", { name: /Ann/ }).getByLabel("Turno ativo")).toBeVisible();
  await expect(sheet.getByRole("tab", { name: /Clovis/ }).getByLabel("Turno ativo")).toHaveCount(0);
});
