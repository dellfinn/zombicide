import { test, expect } from '@playwright/test'

/**
 * C14 — Medição de legibilidade, tempo de quadro e memória após 10 trocas de cenário.
 * Executar com `npm run dev` ativo: `npx playwright test tests/benchmark-c14.spec.ts`.
 */
test('C14: mede tempo de quadro, memória e contagem de elementos após 10 trocas de cenário', async ({
  page,
}, testInfo) => {
  const pageErrors: string[] = []
  page.on('pageerror', err => pageErrors.push(err.message))

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/?sala=bench-c14-' + Date.now(), {waitUntil:'domcontentloaded'})
  await page.getByRole('button',{name:'Acervo 2D',exact:true}).click()
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 })

  const readMetrics = async () =>
    page.evaluate(async () => {
      const frameDeltas: number[] = []
      let last = performance.now()
      await new Promise<void>(resolve => {
        let frames = 0
        const tick = (now: number) => {
          frameDeltas.push(now - last)
          last = now
          frames++
          if (frames >= 10) resolve()
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      const avgFrameMs =
        frameDeltas.reduce((acc, v) => acc + v, 0) / Math.max(1, frameDeltas.length)
      const mem = (performance as unknown as { memory?: { usedJSHeapSize?: number } })
        .memory
      return {
        resolution: `${window.innerWidth}x${window.innerHeight}`,
        canvasCount: document.querySelectorAll('canvas').length,
        avgFrameMs: Math.round(avgFrameMs * 100) / 100,
        usedJSHeapMB: mem?.usedJSHeapSize
          ? Math.round((mem.usedJSHeapSize / (1024 * 1024)) * 100) / 100
          : null,
      }
    })

  const initial = await readMetrics()

  // Executa 10 trocas consecutivas de cenário (0..4 em ciclo)
  const selector = page.getByLabel('Escolher cenário')
  for (let i = 0; i < 10; i++) {
    const missionIdx = String(i % 5)
    await selector.selectOption(missionIdx)
    await expect(page.locator('canvas')).toHaveAttribute('data-ready', missionIdx)
  }

  const final = await readMetrics()

  await testInfo.attach('c14-metrics.json', {
    body: JSON.stringify({ initial, final }, null, 2),
    contentType: 'application/json',
  })

  // Contagem de canvas volta exatamente ao valor inicial (sem vazamento/duplicação de cena)
  expect(final.canvasCount).toBe(initial.canvasCount)
  expect(pageErrors).toEqual([])
})
