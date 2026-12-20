import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

interface HeroQaCase {
  readonly hero: string
  readonly rightHand: string
  readonly fallbackRightHand: string
  readonly leftHand: string
  readonly stance: string
  readonly tag: string
}

const QA_CASES: readonly HeroQaCase[] = [
  { hero: 'baldric', rightHand: 'besta-orc', fallbackRightHand: 'besta', leftHand: '', stance: 'crossbow', tag: 'baldric_besta-orc' },
  { hero: 'clovis', rightHand: 'espada-longa', fallbackRightHand: 'espada', leftHand: '', stance: 'sword_1h', tag: 'clovis_espada-longa' },
  { hero: 'ann', rightHand: 'espada', fallbackRightHand: 'espada', leftHand: 'escudo', stance: 'sword_shield', tag: 'ann_espada-escudo' },
  { hero: 'silas', rightHand: 'arco-longo', fallbackRightHand: 'arco', leftHand: '', stance: 'bow', tag: 'silas_arco-longo' },
  { hero: 'samson', rightHand: 'martelo', fallbackRightHand: 'martelo', leftHand: '', stance: 'heavy_2h', tag: 'samson_martelo' },
  { hero: 'nelly', rightHand: 'adaga', fallbackRightHand: 'adaga', leftHand: '', stance: 'sword_1h', tag: 'nelly_adaga' },
]

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173'
const CAPTURE_DIR = process.env.QA_CAPTURE_DIR ?? ''

test.describe('QA Visual Multi-Frame — Animações Modulares dos 6 Heróis', () => {
  test.setTimeout(90_000)

  for (const item of QA_CASES) {
    test(`${item.hero} com ${item.rightHand}${item.leftHand ? ` + ${item.leftHand}` : ''} (${item.stance})`, async ({ page }) => {
      const consoleErrors: string[] = []
      page.on('pageerror', (err) => consoleErrors.push(err.message))
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text())
      })

      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(`${BASE_URL}/?studio=1&modelo=${item.hero}`, { waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => document.body.innerText.includes('25 clipe(s)'), { timeout: 15_000 })

      await page.evaluate(
        ({ r, fb, l }) => {
          const selects = [...document.querySelectorAll('select')]
          const setVal = (el: HTMLSelectElement, val: string) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
            setter?.call(el, val)
            el.dispatchEvent(new Event('change', { bubbles: true }))
          }
          if (selects[0]) {
            const vals = [...selects[0].options].map((o) => o.value)
            const picked = vals.includes(r) ? r : vals.includes(fb) ? fb : vals.find((v) => v.includes(fb)) ?? ''
            setVal(selects[0], picked)
          }
          if (selects[1]) setVal(selects[1], l)
        },
        { r: item.rightHand, fb: item.fallbackRightHand, l: item.leftHand },
      )
      await page.waitForTimeout(350)

      for (const base of ['repouso', 'atacar'] as const) {
        const clipName = `${base}_${item.stance}`
        const clicked = await page.evaluate((name) => {
          const btns = [...document.querySelectorAll('button')]
          const target = btns.find((b) =>
            [...b.querySelectorAll('span')].some((s) => (s.textContent ?? '').trim().toLowerCase() === name),
          )
          if (target) {
            target.click()
            return true
          }
          return false
        }, clipName)
        expect(clicked, `Clipe ${clipName} deve existir na lista do Debug Studio para ${item.hero}`).toBe(true)
        await page.waitForTimeout(250)

        const frac = base === 'repouso' ? 0.25 : 0.45
        await page.evaluate((f) => {
          const range = document.querySelector<HTMLInputElement>('input[type="range"]')
          if (!range) return
          const max = parseFloat(range.max) || 1
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
          setter?.call(range, String((max * f).toFixed(2)))
          range.dispatchEvent(new Event('input', { bubbles: true }))
          range.dispatchEvent(new Event('change', { bubbles: true }))
        }, frac)
        await page.waitForTimeout(250)

        if (CAPTURE_DIR) {
          fs.mkdirSync(CAPTURE_DIR, { recursive: true })
          await page.screenshot({ path: path.join(CAPTURE_DIR, `${item.tag}_${base}.png`) })
        }
      }

      expect(consoleErrors, `Erros de console/página ao inspecionar ${item.hero}`).toEqual([])
    })
  }
})
