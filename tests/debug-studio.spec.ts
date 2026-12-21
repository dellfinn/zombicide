import process from "node:process";
import { chromium, expect, test, type Browser } from "@playwright/test";

test.describe("Debug Studio 3D — layout, carregamento GLB e troca de modelos", () => {
  test("renderiza layout de 3 colunas, carrega Baldric em WebGL e troca para Lerdo sem erros", async ({
    baseURL,
  }) => {
    const cdpPort = process.env.PLAYWRIGHT_CDP_PORT;
    let cdpBrowser: Browser | null = null;
    let launchedBrowser: Browser | null = null;
    if (cdpPort !== undefined && cdpPort !== "" && baseURL !== undefined && baseURL !== "") {
      const cdpEndpoint = new URL(baseURL);
      cdpEndpoint.port = cdpPort;
      // oxlint-disable-next-line typescript/no-deprecated -- Playwright CDP attachment uses connectOverCDP for headless MCP sessions
      cdpBrowser = await chromium.connectOverCDP(cdpEndpoint.origin);
    } else {
      launchedBrowser = await chromium.launch({
        headless: true,
        args: ["--enable-unsafe-swiftshader"],
      });
    }

    const context =
      cdpBrowser !== null
        ? (cdpBrowser.contexts()[0] ?? (await cdpBrowser.newContext()))
        : await launchedBrowser!.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    try {
      await page.setViewportSize({ width: 1440, height: 900 });

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => {
        pageErrors.push(err.message);
      });

      const targetUrl = new URL("/debug/studio?modelo=baldric", baseURL).toString();
      await page.goto(targetUrl, { waitUntil: "domcontentloaded" });

      // Aguarda o modelo Baldric carregar completamente (status ✓ N clipe(s))
      await expect(page.getByText(/✓\s+\d+\s+clipe\(s\)/)).toBeVisible({ timeout: 25_000 });

      // Aguarda um frame WebGL estável
      await page.waitForTimeout(900);

      // Valida geometria do layout (regressão contra style.css global)
      const topBar = await page.locator('[role="banner"]').boundingBox();
      const sidebarLeft = await page.locator('[aria-label="Catálogo de modelos"]').boundingBox();
      const stage = await page.locator('[aria-label="Visualizador 3D"]').boundingBox();
      const canvas = await page.locator("canvas").first().boundingBox();
      const sidebarRight = await page
        .locator('[aria-label="Inspetor de animações e diagnóstico"]')
        .boundingBox();
      const transport = await page.locator('[aria-label="Controles de reprodução"]').boundingBox();

      expect(topBar).not.toBeNull();
      expect(topBar!.width).toBeGreaterThanOrEqual(1400);
      expect(topBar!.height).toBeLessThanOrEqual(80);

      expect(sidebarLeft).not.toBeNull();
      expect(sidebarLeft!.x).toBeLessThanOrEqual(5);
      expect(sidebarLeft!.width).toBeGreaterThanOrEqual(220);
      expect(sidebarLeft!.height).toBeGreaterThanOrEqual(700);

      expect(stage).not.toBeNull();
      expect(stage!.width).toBeGreaterThanOrEqual(700);
      expect(stage!.height).toBeGreaterThanOrEqual(700);

      expect(canvas).not.toBeNull();
      expect(canvas!.width).toBeGreaterThanOrEqual(700);
      expect(canvas!.height).toBeGreaterThanOrEqual(550);

      expect(sidebarRight).not.toBeNull();
      expect(sidebarRight!.x).toBeGreaterThanOrEqual(1050);
      expect(sidebarRight!.width).toBeGreaterThanOrEqual(280);

      expect(transport).not.toBeNull();
      expect(transport!.width).toBeGreaterThanOrEqual(700);

      if (process.env.SAVE_STUDIO_SCREENSHOTS === "1") {
        await page.screenshot({ path: "/tmp/debug-studio-baldric.png" });
      }

      // Troca para o zumbi Lerdo e valida carregamento
      await page.getByRole("button", { name: /Lerdo/i }).first().click();
      await expect(page).toHaveURL(/modelo=lerdo/);
      await expect(page.getByText(/✓\s+\d+\s+clipe\(s\)/)).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(900);

      if (process.env.SAVE_STUDIO_SCREENSHOTS === "1") {
        await page.screenshot({ path: "/tmp/debug-studio-lerdo.png" });
      }

      expect(consoleErrors, `Erros de console: ${consoleErrors.join("; ")}`).toEqual([]);
      expect(pageErrors, `Exceções de página: ${pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await page.close();
      if (launchedBrowser !== null) {
        await context.close();
        await launchedBrowser.close();
      }
    }
  });
});
