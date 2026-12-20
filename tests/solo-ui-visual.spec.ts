import { chromium, expect, test } from '@playwright/test'

test.describe('Campanha Solo — validação visual dos componentes ornamentais', () => {
  test('renderiza tela Solo com componentes ornamentais sem erros', async ({ baseURL }) => {
    const cdpPort = process.env.PLAYWRIGHT_CDP_PORT
    let cdpBrowser: Awaited<ReturnType<typeof chromium.connectOverCDP>> | null = null
    let launchedBrowser: Awaited<ReturnType<typeof chromium.launch>> | null = null
    if (cdpPort && baseURL) {
      const cdpEndpoint = new URL(baseURL)
      cdpEndpoint.port = cdpPort
      cdpBrowser = await chromium.connectOverCDP(cdpEndpoint.origin)
    } else {
      launchedBrowser = await chromium.launch({
        headless: true,
        args: ['--enable-unsafe-swiftshader'],
      })
    }

    const context = cdpBrowser
      ? cdpBrowser.contexts()[0] ?? (await cdpBrowser.newContext())
      : await launchedBrowser!.newContext({ viewport: { width: 1600, height: 900 } })
    const page = await context.newPage()

    try {
      await page.setViewportSize({ width: 1600, height: 1080 })
      const consoleErrors: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text())
      })

      const targetUrl = new URL('/', baseURL).toString()
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: /Campanha Solo/i }).click()
      await expect(page.getByText(/CAMPANHA SOLO OFFLINE/i)).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(600)

      // Verifica se todas as imagens visíveis (incluindo brasão do cabeçalho e escudos heráldicos) carregaram
      const brokenImgs = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img'))
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.src),
      )
      expect(brokenImgs).toEqual([])

      const outPath = process.env.SOLO_SCREENSHOT_PATH
      if (outPath) {
        await page.screenshot({ path: outPath, fullPage: true })
      }

      expect(consoleErrors).toEqual([])
    } finally {
      await page.close()
      if (launchedBrowser) {
        await context.close()
        await launchedBrowser.close()
      }
    }
  })
})
