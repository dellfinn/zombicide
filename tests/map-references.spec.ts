import process from "node:process";
import { expect, test, type Page } from "@playwright/test";

async function verifyMissionMap(page: Page, index: number, total: number) {
  await page
    .getByLabel("Escolher missão")
    .or(page.getByLabel("Escolher cenário"))
    .selectOption(String(index));
  await expect(page.getByText(new RegExp(`${total}/${total} faces disponíveis`))).toBeVisible();
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveAttribute("data-ready", String(index));
  await expect(page.locator(".piece")).toHaveCount(total);
  await expect(page.getByTitle(/ · (ausente|parcial)$/)).toHaveCount(0);
  const painted = await page.locator("canvas").evaluate((surface: HTMLCanvasElement) => {
    const ctx = surface.getContext("2d");
    if (ctx === null) return false;
    return Array.from({ length: surface.height / 1200 }, (_, i) =>
      [600, 1800].every((x) => ctx.getImageData(x, i * 1200 + 600, 1, 1).data[3] > 0),
    ).every(Boolean);
  });
  expect(painted).toBe(true);
}

test("referências locais completam todas as missões sem quebrar o canvas", async ({
  page,
  request,
}) => {
  const response = await request.get("/__local-map-faces");
  const contentType = response.headers()["content-type"];
  const listing: unknown =
    contentType !== undefined && contentType.startsWith("application/json")
      ? await response.json()
      : null;
  const expected = ["1V", "2R", "3V", "4V", "6R", "7V", "8R", "8V", "9R", "9V"];
  const enabled = Array.isArray(listing) && expected.every((id) => listing.includes(id));
  if (process.env.VERIFY_LOCAL_MAP_FACES === "1") expect(enabled).toBe(true);
  test.skip(!enabled, "13 faces completas dependem do acervo local de desenvolvimento");
  await page.goto("/");
  const archive = page.getByRole("button", { name: "Acervo 2D" });
  if (await archive.isVisible()) {
    const scenarioImages = ["4V", "9R"].map((id) =>
      page.waitForResponse(
        (res) => res.url().endsWith("/__local-map-faces/" + id + ".webp") && res.ok(),
        { timeout: 20_000 },
      ),
    );
    await page.getByLabel("Escolher cenário").selectOption("0");
    await Promise.all(scenarioImages);
    await archive.click();
  }
  await [2, 4, 4, 6, 6].reduce<Promise<void>>(
    (chain, total, index) => chain.then(() => verifyMissionMap(page, index, total)),
    Promise.resolve(),
  );
  await page.getByTitle("8R · completa").click();
  await expect(page.getByText(/Arte oficial de Black Plague/)).toBeVisible();
  await expect(page.getByRole("img", { name: "8R", exact: true })).toBeVisible();
});
