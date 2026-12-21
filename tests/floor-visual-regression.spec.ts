import { expect, test, type Page } from "@playwright/test";

interface FloorCatalogMetrics {
  ready: boolean;
  renderMode: "modular-pbr" | "reference-scan";
  view: "ortho" | "iso";
  lighting: string;
  zoneCount: number;
  transitionCount: number;
  doorExclusionCount: number;
  decalCount: number;
  validationPassed: boolean;
  loadedTextures: number;
  failedTextures: number;
}

declare global {
  interface Window {
    __FLOOR_CATALOG_METRICS__?: FloorCatalogMetrics;
  }
}

interface CanvasPixelAudit {
  width: number;
  height: number;
  nonBackgroundPixels: number;
  distinctColors: number;
  meanLuma: number;
}

function auditCanvasNonBlank(page: Page): Promise<CanvasPixelAudit> {
  return page.evaluate(async () => {
    const canvas = document.querySelector("canvas");
    if (!canvas) {
      throw new Error("Elemento <canvas> não encontrado na cena de catálogo.");
    }

    const dataUrl = canvas.toDataURL("image/png");
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.addEventListener(
        "load",
        () => {
          resolve();
        },
        { once: true },
      );
      img.addEventListener(
        "error",
        () => {
          reject(new Error("Falha ao decodificar snapshot do canvas."));
        },
        { once: true },
      );
      img.src = dataUrl;
    });

    const sampleW = 160;
    const sampleH = 120;
    const offscreen = document.createElement("canvas");
    offscreen.width = sampleW;
    offscreen.height = sampleH;
    const ctx = offscreen.getContext("2d");
    if (!ctx) {
      throw new Error("Contexto 2D indisponível para auditoria de pixels.");
    }
    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

    // Cor de fundo da cena é #141210 -> RGB(20, 18, 16)
    let nonBackgroundPixels = 0;
    let lumaSum = 0;
    const quantizedColors = new Set<number>();

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      const distFromBg = Math.abs(r - 20) + Math.abs(g - 18) + Math.abs(b - 16);
      if (distFromBg > 18) {
        nonBackgroundPixels += 1;
      }
      lumaSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      quantizedColors.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
    }

    const total = sampleW * sampleH;
    return {
      width: canvas.width,
      height: canvas.height,
      nonBackgroundPixels,
      distinctColors: quantizedColors.size,
      meanLuma: total > 0 ? lumaSum / total : 0,
    };
  });
}

async function waitForFloorCatalogReady(page: Page): Promise<FloorCatalogMetrics> {
  await page.waitForFunction(() => Boolean(window.__FLOOR_CATALOG_METRICS__?.ready), undefined, {
    timeout: 45_000,
  });

  return page.evaluate(() => {
    const metrics = window.__FLOOR_CATALOG_METRICS__;
    if (metrics === undefined) {
      throw new Error("Métricas do catálogo de piso indisponíveis.");
    }
    return metrics;
  });
}

const SCENARIOS = [
  {
    name: "ortho-neutral-modular-pbr",
    url: "/preview-floor-catalog.html?view=ortho&lighting=neutral-inspection&mode=modular-pbr",
    expectedMode: "modular-pbr" as const,
    expectedView: "ortho" as const,
  },
  {
    name: "iso-medieval-warm-modular-pbr",
    url: "/preview-floor-catalog.html?view=iso&lighting=medieval-warm&mode=modular-pbr",
    expectedMode: "modular-pbr" as const,
    expectedView: "iso" as const,
  },
  {
    name: "ortho-reference-scan",
    url: "/preview-floor-catalog.html?view=ortho&mode=reference-scan",
    expectedMode: "reference-scan" as const,
    expectedView: "ortho" as const,
  },
] as const;

test.describe("Regressão Visual do Piso Modular PBR (preview-floor-catalog.html)", () => {
  for (const scenario of SCENARIOS) {
    test(`renderiza ${scenario.name} sem erros, com métricas válidas e canvas não vazio`, async ({
      page,
    }, testInfo) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      });
      page.on("pageerror", (err) => {
        pageErrors.push(err.message);
      });

      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(scenario.url, { waitUntil: "domcontentloaded" });

      const metrics = await waitForFloorCatalogReady(page);

      expect(consoleErrors, `Erros de console em ${scenario.name}`).toEqual([]);
      expect(pageErrors, `Exceções pageerror em ${scenario.name}`).toEqual([]);

      expect(metrics.ready).toBe(true);
      expect(metrics.renderMode).toBe(scenario.expectedMode);
      expect(metrics.view).toBe(scenario.expectedView);
      expect(metrics.validationPassed).toBe(true);
      expect(metrics.failedTextures).toBe(0);
      expect(metrics.loadedTextures).toBeGreaterThan(0);
      expect(metrics.zoneCount).toBe(36);
      expect(metrics.transitionCount).toBeGreaterThan(0);
      expect(metrics.doorExclusionCount).toBeGreaterThan(0);

      const canvasAudit = await auditCanvasNonBlank(page);
      expect(canvasAudit.width).toBeGreaterThan(0);
      expect(canvasAudit.height).toBeGreaterThan(0);
      expect(
        canvasAudit.nonBackgroundPixels,
        `Canvas parece vazio/preto em ${scenario.name}`,
      ).toBeGreaterThan(1200);
      expect(
        canvasAudit.distinctColors,
        `Canvas sem variação cromática em ${scenario.name}`,
      ).toBeGreaterThan(20);
      expect(canvasAudit.meanLuma).toBeGreaterThan(15);

      const screenshotPath = testInfo.outputPath(`${scenario.name}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false });
      await testInfo.attach(scenario.name, {
        path: screenshotPath,
        contentType: "image/png",
      });
    });
  }
});
