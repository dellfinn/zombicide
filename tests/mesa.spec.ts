import { test, expect, type Page } from "@playwright/test";

async function openArchive(page: Page, path: string) {
  await page.goto(path);
  const archive = page.getByRole("button", { name: "Acervo 2D" });
  if (await archive.isVisible()) await archive.click();
}

async function selectAndVerifyMission(page: Page, missionIndex: number) {
  const chooseMission = page.getByLabel("Escolher missão").or(page.getByLabel("Escolher cenário"));
  await chooseMission.selectOption(String(missionIndex));
  await expect(page.locator("canvas")).toHaveAttribute("data-ready", String(missionIndex));
  await expect(page.locator("canvas")).toHaveAttribute("width", "2400");
}

test("mesa 2D, mapas e exportação", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openArchive(page, "/?referencias=base&sala=teste-" + Date.now());
  await expect(page.locator("canvas")).toBeVisible();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: info.outputPath("mesa.png") });
  await [0, 1, 2, 3, 4].reduce<Promise<void>>(
    (chain, n) => chain.then(() => selectAndVerifyMission(page, n)),
    Promise.resolve(),
  );
  await expect(page.locator("canvas")).toHaveAttribute("height", "3600");
  await expect(page.getByTitle("8R · ausente")).toBeVisible();
  await page.getByTitle("2R · parcial").click();
  await expect(page.locator(".inspect")).toContainText("2R");
  await page.keyboard.press("Escape");
  const download = page.waitForEvent("download");
  await page.getByText("Baixar PNG").click();
  expect((await download).suggestedFilename()).toBe("missao-4.png");
  expect(errors).toEqual([]);
});

test("encaixar, girar e exportar peças locais", async ({ page }) => {
  await page.goto("/mapas.html");
  await page.locator("input").setInputFiles(
    ["1A", "2B"].map((name) => ({
      name: name + ".svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>',
      ),
    })),
  );
  await expect(page.locator("figure")).toHaveCount(2);
  await page.getByText("Girar").first().click();
  await expect(page.locator("figure").first()).toContainText("90°");
  await page.getByText("Avançar").first().click();
  await expect(page.locator("figure").first()).toContainText("2B");
  const download = page.waitForEvent("download");
  await page.getByText("Exportar PNG").click();
  expect((await download).suggestedFilename()).toBe("mapa.png");
});

test("dados e acervo físico", async ({ page }) => {
  await openArchive(page, "/");
  await page.getByText("Rolar 6 dados").click();
  await expect(page.locator(".dice svg")).toHaveCount(6);
  await page.getByRole("button", { name: "Acervo", exact: true }).click();
  await expect(page.locator(".inventory li")).toHaveCount(125);
  await page.locator(".inventory input[type=file]").setInputFiles({
    name: "Z01.png",
    mimeType: "image/png",
    buffer: await page.locator(".dice").screenshot(),
  });
  await expect(page.locator(".inventory li img")).toHaveCount(1);
});

test("preencher 8R com arquivo quadrado", async ({ page }) => {
  await openArchive(page, "/?referencias=base");
  const buffer = await page.locator(".piece").first().screenshot();
  await page.locator("#faces").setInputFiles({ name: "8R.png", mimeType: "image/png", buffer });
  await expect(page.getByTitle("8R · completa")).toBeVisible();
});

test("referências dos personagens disponíveis para inspeção", async ({ page }) => {
  await openArchive(page, "/");
  await page.getByRole("button", { name: "Acervo", exact: true }).click();
  await page.getByText("Personagens · 5 referências").click();
  await expect(page.locator(".portraits img")).toHaveCount(5);
  await expect(page.getByText("Ann · evento")).toBeVisible();
});

test("acervo associa nomes em português e inglês sem misturar expansões", async ({ page }) => {
  await openArchive(page, "/");
  await page.getByRole("button", { name: "Acervo", exact: true }).click();
  const search = page.getByPlaceholder("Buscar por ID, nome em português ou inglês");
  const rows = page.locator(".inventory li");
  await search.fill("short sword");
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: "Espada Curta inicial" })).toHaveCount(3);
  await search.fill("z47");
  await expect(rows).toContainText("Double Spawn");
  await search.fill("Kings Mace");
  await expect(rows).toHaveCount(0);
});
