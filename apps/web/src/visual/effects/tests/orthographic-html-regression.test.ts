import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const WEB_SRC_DIR = fileURLToPath(new URL("../../..", import.meta.url));

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const name = typeof entry === "string" ? entry : entry.name;
    const fullPath = path.join(dir, name);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      out.push(...collectTsxFiles(fullPath));
    } else if (name.endsWith(".tsx")) {
      out.push(fullPath);
    }
  }
  return out;
}

function extractHtmlOpeningTags(source: string): string[] {
  const matches = source.match(/<Html\b[\s\S]*?>/g);
  return matches ?? [];
}

describe("regressão visual 3D (câmera ortográfica, Html portals e badges de hover)", () => {
  it("proíbe distanceFactor em <Html> na cena ortográfica (evita explosão de escala >1000x)", () => {
    const tsxFiles = collectTsxFiles(WEB_SRC_DIR);
    assert.ok(tsxFiles.length > 0, "Deve encontrar arquivos .tsx em apps/web/src");

    const offenders: string[] = [];
    for (const file of tsxFiles) {
      const content = readFileSync(file, "utf8");
      for (const tag of extractHtmlOpeningTags(content)) {
        if (/\bdistanceFactor\b/.test(tag)) {
          offenders.push(`${path.relative(WEB_SRC_DIR, file)}: ${tag.replaceAll(/\s+/g, " ")}`);
        }
      }
    }

    assert.deepEqual(
      offenders,
      [],
      `Encontrado <Html distanceFactor> em cena ortográfica (causa artefato gigante): ${offenders.join("; ")}`,
    );
  });

  it("mantém zIndexRange explícito abaixo do HUD e pointerEvents none nos <Html> de effects e enemies", () => {
    const dirs = [
      path.join(WEB_SRC_DIR, "visual/effects"),
      path.join(WEB_SRC_DIR, "visual/enemies"),
    ];
    const files = dirs.flatMap((dir) => collectTsxFiles(dir));
    const missingZIndex: string[] = [];
    const missingPointerNone: string[] = [];

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      for (const tag of extractHtmlOpeningTags(content)) {
        const rel = path.relative(WEB_SRC_DIR, file);
        const zMatch = tag.match(/zIndexRange=\{\[\s*(\d+)\s*,\s*(\d+)\s*\]\}/);
        if (!zMatch) {
          missingZIndex.push(rel);
        } else {
          const maxZ = Number(zMatch[1]);
          assert.ok(
            maxZ < 17_000_000,
            `${rel}: zIndexRange máximo (${maxZ}) deve ficar abaixo do GameHudLayout (17000000)`,
          );
        }
        if (!/pointerEvents:\s*['"]none['"]/.test(tag)) {
          missingPointerNone.push(rel);
        }
      }
    }

    assert.deepEqual(
      missingZIndex,
      [],
      `Faltando zIndexRange em <Html>: ${missingZIndex.join(", ")}`,
    );
    assert.deepEqual(
      missingPointerNone,
      [],
      `Faltando pointerEvents: 'none' em <Html>: ${missingPointerNone.join(", ")}`,
    );
  });

  it("impede sobreposição de badge de zona com badge de rota no hover (pathDestinationZoneId)", () => {
    const navLayerSrc = readFileSync(
      path.join(WEB_SRC_DIR, "visual/navigation/components/NavigationLayer.tsx"),
      "utf8",
    );
    const zoneOverlaysSrc = readFileSync(
      path.join(WEB_SRC_DIR, "visual/navigation/components/ZoneOverlays.tsx"),
      "utf8",
    );
    const pathOverlaySrc = readFileSync(
      path.join(WEB_SRC_DIR, "visual/navigation/components/PathAndLosOverlay.tsx"),
      "utf8",
    );

    assert.match(navLayerSrc, /pathDestinationZoneId=\{/);
    assert.match(zoneOverlaysSrc, /!isPathDestination/);
    assert.match(pathOverlaySrc, /zIndexRange=\{\[\s*20\s*,\s*0\s*\]\}/);
  });

  it("mantém modais (OrnateDialog / TradeModal e SoloOutcomeModal) acima do GameHudLayout e centralizados", () => {
    const hudCss = readFileSync(
      path.join(WEB_SRC_DIR, "visual/hud/GameHudLayout.module.css"),
      "utf8",
    );
    const hudMatch = hudCss.match(/\.overlay\s*\{[\s\S]*?z-index:\s*(\d+)\s*;/);
    assert.ok(hudMatch, "GameHudLayout .overlay deve declarar z-index explícito");
    const hudZ = Number(hudMatch[1]);

    const modalsCss = readFileSync(path.join(WEB_SRC_DIR, "visual/ui/styles/modals.css"), "utf8");
    const dialogBackdropMatch = modalsCss.match(
      /\.dialogBackdrop\s*\{[\s\S]*?z-index:\s*(\d+)\s*;/,
    );
    assert.ok(dialogBackdropMatch, "modals.css .dialogBackdrop deve declarar z-index explícito");
    assert.ok(
      Number(dialogBackdropMatch[1]) > hudZ,
      `OrnateDialog .dialogBackdrop (${dialogBackdropMatch[1]}) deve ficar acima do GameHudLayout (${hudZ})`,
    );

    const outcomeCss = readFileSync(
      path.join(WEB_SRC_DIR, "visual/singleplayer/SoloOutcomeModal.module.css"),
      "utf8",
    );
    const outcomeBackdropMatch = outcomeCss.match(/\.backdrop\s*\{[\s\S]*?z-index:\s*(\d+)\s*;/);
    assert.ok(
      outcomeBackdropMatch,
      "SoloOutcomeModal.module.css .backdrop deve declarar z-index explícito",
    );
    assert.ok(
      Number(outcomeBackdropMatch[1]) > hudZ,
      `SoloOutcomeModal .backdrop (${outcomeBackdropMatch[1]}) deve ficar acima do GameHudLayout (${hudZ})`,
    );

    const dialogTsx = readFileSync(path.join(WEB_SRC_DIR, "visual/ui/OrnateDialog.tsx"), "utf8");
    assert.match(
      dialogTsx,
      /position:\s*["'](?:relative|static)["']/,
      "OrnateDialog <dialog open> deve neutralizar position: absolute do UA para centralizar corretamente",
    );
  });
});
