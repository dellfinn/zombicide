import { expect, test } from "@playwright/test";

test.describe("Outskirts overlap guard", () => {
  test("cena 3D em execução não reporta alertas de sobreposição nos outskirts", async ({
    page,
  }) => {
    const overlapErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("[outskirts]")) {
        overlapErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1600, height: 960 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Campanha Solo/i }).click();
    await page.getByRole("button", { name: /Iniciar/i }).click();
    await page.waitForSelector("canvas", { timeout: 20_000 });
    await page.waitForTimeout(2500);

    expect(overlapErrors).toEqual([]);
  });
});
