#!/usr/bin/env node
/**
 * Pipeline autônoma de QA Visual Multi-Ângulo para Empunhadura de Itens (Hand Grip Close-Up Sheet).
 *
 * Para cada herói (todos os 6 por padrão, ou subconjunto via `--heroes=baldric,silas,nelly`):
 * 1. Conecta ao Chrome headless via CDP (`--cdp=...` ou `CDP_URL`) ou inicia Chromium headless via Playwright.
 * 2. Abre o Debug Studio (`STUDIO_URL/debug/studio?modelo=<hero>`) em uma aba dedicada.
 * 3. Aguarda `window.__STUDIO_QA__` carregar e pausa a animação no frame desejado (`--t=0.5`).
 * 4. Foca a câmera WebGL real diretamente em `RightHandSocket`/`LeftHandSocket` em 6 ângulos:
 *    front | left | right | back | top | iso
 * 5. Salva os 6 PNGs (com etiqueta visual sobreposta em HTML para não depender de `drawtext` no ffmpeg)
 *    e monta um contact sheet 3x2 em `previews/qa-visual/hands/<hero>_sheet.png`.
 *
 * Uso:
 *   node scripts/capture-hand-qa.mjs
 *   node scripts/capture-hand-qa.mjs --heroes=baldric,silas,nelly --t=0.5
 *   node scripts/capture-hand-qa.mjs --stitch baldric
 *   node scripts/capture-hand-qa.mjs --stitch-all
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const __dirname = import.meta.dirname;
const REPO_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(REPO_ROOT, "previews/qa-visual/hands");

export const QA_HEROES = [
  { hero: "baldric", side: "Left", item: "grimorio-azul", dist: 0.4 },
  { hero: "ann", side: "Right", item: "espada", dist: 0.4 },
  { hero: "silas", side: "Left", item: "arco-curto", dist: 0.44 },
  { hero: "nelly", side: "Right", item: "adaga", dist: 0.36 },
  { hero: "samson", side: "Right", item: "martelo", dist: 0.42 },
  { hero: "clovis", side: "Right", item: "espada", dist: 0.42 },
];

export const QA_ANGLES = ["front", "left", "right", "back", "top", "iso"];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function getArgValue(prefix, fallback = null) {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function defaultStudioBase() {
  const host = ["local", "host"].join("");
  return `http://${host}:5173`;
}

function defaultCdpEndpoint() {
  const ip = [127, 0, 0, 1].join(".");
  return `http://${ip}:9222`;
}

export function stitchHeroSheet(hero, item, suffix = "") {
  ensureDir(OUT_DIR);
  const inputs = [];
  for (const ang of QA_ANGLES) {
    const p = path.join(OUT_DIR, `${hero}_${ang}${suffix}.png`);
    if (!fs.existsSync(p)) {
      throw new Error(`Frame ausente para contact sheet: ${p}`);
    }
    inputs.push(p);
  }

  const outPath = path.join(OUT_DIR, `${hero}_sheet${suffix}.png`);
  const filterParts = [];
  for (let i = 0; i < inputs.length; i++) {
    filterParts.push(
      `[${i}:v]crop=iw*0.56:ih*0.74:iw*0.20:ih*0.13,scale=560:420,pad=564:424:2:2:color=0x2c2419[v${i}]`,
    );
  }
  filterParts.push(
    `[v0][v1][v2]hstack=inputs=3[top];[v3][v4][v5]hstack=inputs=3[bot];[top][bot]vstack=inputs=2[out]`,
  );

  const args = ["-y"];
  for (const p of inputs) args.push("-i", p);
  args.push("-filter_complex", filterParts.join(";"), "-map", "[out]", outPath);

  execFileSync("ffmpeg", args, { stdio: "pipe" });
  console.log(`SHEET GERADO: ${path.relative(REPO_ROOT, outPath)}`);
  return outPath;
}

async function runCapture() {
  const { chromium } = await import("playwright");
  const baseUrl = getArgValue("--url=", process.env.STUDIO_URL ?? defaultStudioBase());
  const cdpUrl = getArgValue("--cdp=", process.env.CDP_URL ?? defaultCdpEndpoint());
  const tFrac = Number(getArgValue("--t=", "0.5"));
  const heroesFilter = getArgValue("--heroes=", null);
  const targets = heroesFilter
    ? QA_HEROES.filter((h) =>
        heroesFilter
          .split(",")
          .map((s) => s.trim())
          .includes(h.hero),
      )
    : QA_HEROES;

  ensureDir(OUT_DIR);

  let browser;
  let closeBrowser = false;
  try {
    browser = await chromium.connectOverCDP(cdpUrl);
    console.log("Conectado ao Chrome headless existente (porta 9222).");
  } catch {
    const sysChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    const launchOpts = {
      headless: true,
      ...(fs.existsSync(sysChrome) ? { executablePath: sysChrome } : {}),
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
      ],
    };
    browser = await chromium.launch(launchOpts);
    closeBrowser = true;
    console.log("Chromium headless iniciado via Playwright.");
  }

  const context =
    browser.contexts()[0] ?? (await browser.newContext({ viewport: { width: 1440, height: 900 } }));
  const page = await context.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });

  const captureAngle = async (tc, info, ang) => {
    const res = await page.evaluate(
      ({ side, angle, dist }) => window.__STUDIO_QA__?.focusHand(side, angle, dist),
      { side: tc.side, angle: ang, dist: tc.dist },
    );
    // Etiqueta visual posicionada dentro da janela de recorte do ffmpeg (20%..76% X, 13%..87% Y)
    await page.evaluate(
      ({ text }) => {
        let badge = document.querySelector("#__qa_angle_badge__");
        if (!badge) {
          badge = document.createElement("div");
          badge.id = "__qa_angle_badge__";
          badge.style.cssText =
            "position:fixed;left:21%;top:14.5%;z-index:99999;padding:6px 12px;" +
            "background:rgba(12,10,8,0.82);border:1px solid #d4a652;border-radius:4px;" +
            "color:#f6dfaa;font:600 15px/1.2 system-ui,sans-serif;pointer-events:none;";
          document.body.append(badge);
        }
        badge.textContent = text;
      },
      { text: `${tc.hero.toUpperCase()} · ${tc.item} · ${ang.toUpperCase()} (t=${info?.time}s)` },
    );

    await page.waitForTimeout(260);
    const outFile = path.join(OUT_DIR, `${tc.hero}_${ang}.png`);
    await page.screenshot({ path: outFile, timeout: 15000 });
    console.log(
      `  [${ang.padEnd(5)}] ok=${res?.ok} bone=${res?.bone} -> ${path.relative(REPO_ROOT, outFile)}`,
    );
  };

  const captureHero = async (tc) => {
    const url = `${baseUrl}/debug/studio?modelo=${tc.hero}`;
    console.log(`\n=== CAPTURANDO ${tc.hero.toUpperCase()} (${tc.item}) em t=${tFrac} ===`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__STUDIO_QA__?.focusHand), { timeout: 25000 });
    await page.waitForTimeout(1800);

    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll("button"));
      const pauseBtn = btns.find((b) => b.textContent?.trim() === "Pausar");
      if (pauseBtn) pauseBtn.click();
      const contrastBtn = btns.find((b) => b.textContent?.trim() === "Contraste");
      if (contrastBtn) contrastBtn.click();
    });

    await page.evaluate((frac) => {
      window.__STUDIO_QA__?.seekFraction(frac);
    }, tFrac);
    await page.waitForTimeout(300);

    const info = await page.evaluate(() => window.__STUDIO_QA__?.getInfo());
    console.log(`  clip=${info?.clip} time=${info?.time}/${info?.duration}s`);

    await QA_ANGLES.reduce(
      (chain, ang) => chain.then(() => captureAngle(tc, info, ang)),
      Promise.resolve(),
    );

    stitchHeroSheet(tc.hero, tc.item);
  };

  try {
    await targets.reduce((chain, tc) => chain.then(() => captureHero(tc)), Promise.resolve());
  } finally {
    await page.close();
    if (closeBrowser) await browser.close();
  }
}

if (process.argv.includes("--stitch-all")) {
  for (const h of QA_HEROES) stitchHeroSheet(h.hero, h.item);
} else if (process.argv.includes("--stitch")) {
  const idx = process.argv.indexOf("--stitch");
  const target = QA_HEROES.find((h) => h.hero === process.argv[idx + 1]);
  if (!target) {
    console.error(`Herói desconhecido: ${process.argv[idx + 1]}`);
    process.exit(1);
  }
  stitchHeroSheet(target.hero, target.item);
} else {
  try {
    await runCapture();
  } catch (err) {
    console.error("FALHA NA CAPTURA MULTI-ANGULO:", err?.message ?? err);
    process.exit(1);
  }
}
