import { expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

test.describe("WebGPU — Estabilidade pós-loading e fluidez entre ações", () => {
  test("carrega a mesa sem travamento pós-loading e executa ações sem freezes nem warnings WebGPU", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const consoleWarnings: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
      if (msg.type() === "warning") consoleWarnings.push(msg.text());
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto(`${BASE_URL}/?renderer=webgpu`, { waitUntil: "domcontentloaded" });

    // Inicia partida (Continuar Partida se houver save, ou Campanha Solo)
    const continueBtn = page.getByRole("button", { name: /Continuar partida salva/i });
    const hasContinue = await continueBtn
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasContinue) {
      await continueBtn.click();
    } else {
      await page.getByRole("button", { name: /Campanha Solo/i }).click();
      await page
        .getByRole("button", { name: /Iniciar|Começar|Jogar/i })
        .first()
        .click();
    }

    // Aguarda o overlay de loading sumir (preload + settle de frames WebGPU)
    const loadingText = page.getByText("Preparando a mesa 3D...");
    await expect(loadingText).toBeHidden({ timeout: 20_000 });

    const metrics = await page.evaluate(async () => {
      const state = {
        gaps: [] as { t: number; dt: number }[],
        longTasks: [] as { t: number; dur: number }[],
        startedAt: performance.now(),
        lastRaf: performance.now(),
        active: true,
      };
      try {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration >= 50) {
              state.longTasks.push({
                t: Math.round(entry.startTime - state.startedAt),
                dur: Math.round(entry.duration),
              });
            }
          }
        });
        obs.observe({ entryTypes: ["longtask"] });
      } catch {
        // PerformanceObserver longtask opcional
      }
      const tick = (now: number) => {
        const dt = now - state.lastRaf;
        state.lastRaf = now;
        if (dt >= 50) {
          state.gaps.push({ t: Math.round(now - state.startedAt), dt: Math.round(dt) });
        }
        if (state.active) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);

      // Janela pós-loading de 800ms
      await new Promise<void>((resolve) => {
        setTimeout(() => {
          resolve();
        }, 800);
      });
      const postLoadingMaxGap = state.gaps.reduce((m, g) => Math.max(m, g.dt), 0);
      const postLoadingMaxTask = state.longTasks.reduce((m, l) => Math.max(m, l.dur), 0);

      const actionResults: { action: string; maxGap: number; maxTask: number }[] = [];
      const labels = ["MOVER", "BARULHO", "ENCERRAR"] as const;
      await labels.reduce<Promise<boolean>>(
        (chain, label) =>
          chain.then(async () => {
            state.gaps = [];
            state.longTasks = [];
            state.startedAt = performance.now();
            const btn = Array.from(document.querySelectorAll("button")).find(
              (b) => b.textContent?.includes(label) && !b.disabled,
            );
            if (!btn) return false;
            btn.click();
            await new Promise<void>((resolve) => {
              setTimeout(() => {
                resolve();
              }, 700);
            });
            actionResults.push({
              action: label,
              maxGap: state.gaps.reduce((m, g) => Math.max(m, g.dt), 0),
              maxTask: state.longTasks.reduce((m, l) => Math.max(m, l.dur), 0),
            });
            return true;
          }),
        Promise.resolve(true),
      );

      state.active = false;
      return { postLoadingMaxGap, postLoadingMaxTask, actionResults };
    });

    expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    expect(consoleWarnings, `Console warnings: ${consoleWarnings.join("; ")}`).toEqual([]);
    expect(metrics.postLoadingMaxGap).toBeLessThan(250);
    expect(metrics.postLoadingMaxTask).toBeLessThan(250);
    for (const res of metrics.actionResults) {
      expect(res.maxGap, `Freeze em ação ${res.action}`).toBeLessThan(250);
      expect(res.maxTask, `Long task em ação ${res.action}`).toBeLessThan(250);
    }
  });
});
