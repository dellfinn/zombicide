#!/usr/bin/env node
/**
 * Validador contínuo e determinístico de sobreposições nos arredores (outskirts).
 *
 * Verifica:
 * 1. Sincronismo entre OUTSKIRTS_MODEL_FOOTPRINTS e os bounding boxes reais dos
 *    arquivos .glb em apps/web/public/models/outskirts/.
 * 2. Zero sobreposições OBB-vs-OBB (SAT 2D no plano XZ com folga mínima) entre
 *    todos os itens gerados por computeOutskirtsPlacements().
 * 3. Zero invasões de OBB sobre a área jogável do tabuleiro (BoardBounds).
 *
 * Uso:
 *   node scripts/validate-outskirts-overlaps.mjs
 *   node scripts/validate-outskirts-overlaps.mjs --watch
 *   node scripts/validate-outskirts-overlaps.mjs --interval 60
 *   node scripts/validate-outskirts-overlaps.mjs --json
 */

import { existsSync, readdirSync, readFileSync, watch } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT_DIR = resolve(__dirname, "..");
const MODELS_DIR = resolve(ROOT_DIR, "apps/web/public/models/outskirts");
const EFFECTS_DIR = resolve(ROOT_DIR, "apps/web/src/visual/effects");
const LAYOUT_MODULE_PATH = resolve(EFFECTS_DIR, "outskirtsLayout.ts");

const FOOTPRINT_TOLERANCE = 0.02;

const GRIDS = [
  [1, 1],
  [1, 2],
  [2, 1],
  [2, 2],
  [2, 3],
  [3, 2],
  [3, 3],
  [3, 4],
  [4, 3],
  [4, 4],
];

const SEEDS = [1337, 0, 42, 777, 1001, 4242, 9009, 99999];
const TILE_SIZES = [4.0, 5.0, 6.0];
const CENTERS = [
  [0, 0],
  [12.5, -7.5],
];

function parseGlbFootprint(filePath) {
  const buf = readFileSync(filePath);
  if (buf.byteLength < 20 || buf.toString("ascii", 0, 4) !== "glTF") {
    throw new Error(`Arquivo GLB inválido: ${filePath}`);
  }
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const posIdx = prim.attributes?.POSITION;
      if (typeof posIdx !== "number") continue;
      const acc = json.accessors?.[posIdx];
      if (!acc?.min || !acc?.max) continue;
      minX = Math.min(minX, acc.min[0]);
      maxX = Math.max(maxX, acc.max[0]);
      minZ = Math.min(minZ, acc.min[2]);
      maxZ = Math.max(maxZ, acc.max[2]);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    throw new TypeError(`Não foi possível extrair bounds POSITION de ${filePath}`);
  }

  return {
    halfX: Math.round(Math.max(Math.abs(minX), Math.abs(maxX)) * 1000) / 1000,
    halfZ: Math.round(Math.max(Math.abs(minZ), Math.abs(maxZ)) * 1000) / 1000,
  };
}

function loadRealGlbFootprints() {
  if (!existsSync(MODELS_DIR)) {
    throw new Error(`Diretório de modelos outskirts não encontrado: ${MODELS_DIR}`);
  }
  const footprints = {};
  const files = readdirSync(MODELS_DIR)
    .filter((f) => f.endsWith(".glb"))
    .toSorted();

  for (const file of files) {
    footprints[file] = parseGlbFootprint(join(MODELS_DIR, file));
  }
  return footprints;
}

function makeBounds(cols, rows, tileSize = 5.0, centerX = 0, centerZ = 0) {
  const width = cols * tileSize;
  const depth = rows * tileSize;
  return {
    minX: centerX - width / 2,
    maxX: centerX + width / 2,
    minZ: centerZ - depth / 2,
    maxZ: centerZ + depth / 2,
    width,
    depth,
    center: [centerX, 0, centerZ],
    cols,
    rows,
    tileSize,
    tileThickness: 0.25,
  };
}

async function runValidation({ cacheBust = false } = {}) {
  const startedAt = Date.now();
  const moduleUrl = `${pathToFileURL(LAYOUT_MODULE_PATH).href}${cacheBust ? `?t=${Date.now()}` : ""}`;
  const mod = await import(moduleUrl);

  const {
    OUTSKIRTS_BOARD_FOOTPRINT_GAP,
    OUTSKIRTS_MIN_ITEM_GAP,
    OUTSKIRTS_MODEL_FOOTPRINTS,
    OUTSKIRTS_SAFETY_MARGIN,
    computeBoardClearance,
    computeOutskirtsPlacements,
    validateOutskirtsPlacements,
  } = mod;

  const realFootprints = loadRealGlbFootprints();
  const footprintDrifts = [];
  const missingModels = [];

  for (const [file, real] of Object.entries(realFootprints)) {
    const declared = OUTSKIRTS_MODEL_FOOTPRINTS[file];
    if (!declared) {
      footprintDrifts.push({
        modelFile: file,
        reason: "ausente em OUTSKIRTS_MODEL_FOOTPRINTS",
        real,
      });
      continue;
    }
    const dx = Math.abs(declared.halfX - real.halfX);
    const dz = Math.abs(declared.halfZ - real.halfZ);
    if (dx > FOOTPRINT_TOLERANCE || dz > FOOTPRINT_TOLERANCE) {
      footprintDrifts.push({
        modelFile: file,
        reason: `drift de footprint (dx=${dx.toFixed(3)}, dz=${dz.toFixed(3)})`,
        declared,
        real,
      });
    }
  }

  for (const file of Object.keys(OUTSKIRTS_MODEL_FOOTPRINTS)) {
    if (!realFootprints[file]) {
      missingModels.push(file);
    }
  }

  const failures = [];
  let scenariosChecked = 0;

  for (const [cols, rows] of GRIDS) {
    for (const seed of SEEDS) {
      const tileSizesToCheck = seed === 1337 ? TILE_SIZES : [5.0];
      for (const tileSize of tileSizesToCheck) {
        const centersToCheck = seed === 1337 && tileSize === 5.0 ? CENTERS : [[0, 0]];
        for (const [cx, cz] of centersToCheck) {
          scenariosChecked += 1;
          const bounds = makeBounds(cols, rows, tileSize, cx, cz);
          const vaultExclusions =
            seed === 1337 && tileSize === 5.0 && cx === 0 && cz === 0
              ? [
                  {
                    id: "vault:yellow",
                    minX: bounds.maxX + 1.8,
                    maxX: bounds.maxX + 5.2,
                    minZ: bounds.center[2] - 2.6,
                    maxZ: bounds.center[2] + 0.8,
                  },
                  {
                    id: "vault:violet",
                    minX: bounds.maxX + 1.8,
                    maxX: bounds.maxX + 5.2,
                    minZ: bounds.center[2] + 1.4,
                    maxZ: bounds.center[2] + 4.8,
                  },
                ]
              : [];
          const placements = computeOutskirtsPlacements(bounds, seed, vaultExclusions);

          for (const p of placements) {
            if (!realFootprints[p.modelFile]) {
              missingModels.push(p.modelFile);
            }
            const clearance = computeBoardClearance(p.position[0], p.position[2], bounds);
            if (clearance < OUTSKIRTS_SAFETY_MARGIN - 1e-3) {
              failures.push({
                scenario: `${cols}x${rows} tileSize=${tileSize} center=(${cx},${cz}) seed=${seed}`,
                type: "safety-margin",
                detail: `${p.id} clearance=${clearance.toFixed(3)} < ${OUTSKIRTS_SAFETY_MARGIN}`,
              });
            }
          }

          // Valida com folga mínima usando os footprints REAIS lidos dos arquivos .glb
          const result = validateOutskirtsPlacements(placements, bounds, {
            minItemGap: OUTSKIRTS_MIN_ITEM_GAP - 0.02,
            minBoardGap: OUTSKIRTS_BOARD_FOOTPRINT_GAP - 0.02,
            footprints: realFootprints,
            exclusionZones: vaultExclusions,
          });

          if (!result.ok) {
            for (const ov of result.overlaps) {
              failures.push({
                scenario: `${cols}x${rows} tileSize=${tileSize} center=(${cx},${cz}) seed=${seed}`,
                type: "item-overlap",
                detail: `${ov.idA} (${ov.modelA}) <-> ${ov.idB} (${ov.modelB}) overlap=${ov.overlap}u`,
              });
            }
            for (const inv of result.boardInvasions) {
              failures.push({
                scenario: `${cols}x${rows} tileSize=${tileSize} center=(${cx},${cz}) seed=${seed}`,
                type: "board-invasion",
                detail: `${inv.id} (${inv.modelFile}) invadiu tabuleiro em ${inv.invasion}u`,
              });
            }
          }
        }
      }
    }
  }

  const ok = footprintDrifts.length === 0 && missingModels.length === 0 && failures.length === 0;

  return {
    ok,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    modelsChecked: Object.keys(realFootprints).length,
    scenariosChecked,
    footprintDrifts,
    missingModels: [...new Set(missingModels)],
    failures,
  };
}

function printReport(report, asJson) {
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const status = report.ok ? "OK" : "FALHA";
  console.log(
    `[validate-outskirts] ${status} (${report.modelsChecked} GLBs, ${report.scenariosChecked} cenários, ${report.durationMs}ms)`,
  );

  if (report.missingModels.length > 0) {
    console.error("  Modelos ausentes no disco:");
    for (const m of report.missingModels) console.error(`    - ${m}`);
  }
  if (report.footprintDrifts.length > 0) {
    console.error("  Divergência entre OUTSKIRTS_MODEL_FOOTPRINTS e os .glb reais:");
    for (const d of report.footprintDrifts) {
      console.error(`    - ${d.modelFile}: ${d.reason} (real=${JSON.stringify(d.real)})`);
    }
  }
  if (report.failures.length > 0) {
    console.error(`  Violações de posicionamento (${report.failures.length}):`);
    for (const f of report.failures.slice(0, 30)) {
      console.error(`    - [${f.type}] ${f.scenario}: ${f.detail}`);
    }
    if (report.failures.length > 30) {
      console.error(`    ... e mais ${report.failures.length - 30} violações.`);
    }
  }
}

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const watchMode = args.includes("--watch");
const intervalIdx = args.indexOf("--interval");
const intervalSec = intervalIdx >= 0 ? Number(args[intervalIdx + 1]) : 0;

if (watchMode || (Number.isFinite(intervalSec) && intervalSec > 0)) {
  let running = false;
  let pending = false;

  const trigger = async (reason) => {
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      if (!asJson) {
        console.log(`\n[validate-outskirts] Executando validação (${reason})...`);
      }
      const report = await runValidation({ cacheBust: true });
      printReport(report, asJson);
    } catch (err) {
      console.error("[validate-outskirts] Erro ao validar:", err);
    } finally {
      running = false;
      if (pending) {
        pending = false;
        void trigger("alteração pendente");
      }
    }
  };

  await trigger("inicial");

  if (watchMode) {
    let debounce = null;
    const onChange = (label) => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        void trigger(label);
      }, 200);
    };
    watch(EFFECTS_DIR, (_event, filename) => {
      if (filename && filename.toLowerCase().includes("outskirts")) {
        onChange(`alteração em ${filename}`);
      }
    });
    watch(MODELS_DIR, (_event, filename) => {
      if (filename && filename.endsWith(".glb")) {
        onChange(`GLB atualizado: ${filename}`);
      }
    });
    console.log(
      "[validate-outskirts] Monitorando alterações em outskirts*.ts e public/models/outskirts/*.glb (Ctrl+C para sair).",
    );
  }

  if (Number.isFinite(intervalSec) && intervalSec > 0) {
    console.log(`[validate-outskirts] Revalidação periódica ativa a cada ${intervalSec}s.`);
    setInterval(() => {
      void trigger(`intervalo ${intervalSec}s`);
    }, intervalSec * 1000);
  }
} else {
  const report = await runValidation();
  printReport(report, asJson);
  process.exit(report.ok ? 0 : 1);
}
