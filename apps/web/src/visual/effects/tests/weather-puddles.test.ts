import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import type { BoardBounds } from "../../board/types.ts";
import { computeBoardClearance } from "../outskirtsLayout.ts";
import { OUTSKIRTS_GROUND_Y } from "../outskirtsMaterials.ts";

interface PuddlePlacement {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly radius: number;
  readonly rotationY: number;
  readonly aspectRatio: number;
  readonly seedOffset: number;
}

interface WeatherAndPuddlesModule {
  computePuddlePlacements: (bounds: BoardBounds, seed?: number) => readonly PuddlePlacement[];
  PUDDLE_MIN_COUNT: number;
  PUDDLE_MAX_COUNT: number;
  PUDDLE_MIN_RADIUS: number;
  PUDDLE_MAX_RADIUS: number;
  PUDDLE_Y_OFFSET: number;
}

function makeBounds(
  cols: number,
  rows: number,
  tileSize = 5.0,
  centerX = 0,
  centerZ = 0,
): BoardBounds {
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

function isWeatherMod(v: unknown): v is WeatherAndPuddlesModule {
  return (
    typeof v === "object" &&
    v !== null &&
    "computePuddlePlacements" in v &&
    typeof v.computePuddlePlacements === "function"
  );
}

let weatherModPromise: Promise<WeatherAndPuddlesModule> | null = null;

function loadWeatherModule(): Promise<WeatherAndPuddlesModule> {
  if (weatherModPromise) return weatherModPromise;
  weatherModPromise = (async () => {
    const entry = decodeURIComponent(new URL("../WeatherAndPuddles.tsx", import.meta.url).pathname);

    const result = await build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: "esm",
      platform: "neutral",
      jsx: "automatic",
      logLevel: "silent",
      plugins: [
        {
          name: "stub-browser-runtime",
          setup(b) {
            b.onResolve(
              { filter: /^(react|react\/jsx-runtime|@react-three\/fiber|three)$/ },
              (args) => ({
                path: args.path,
                namespace: "runtime-stub",
              }),
            );
            b.onLoad({ filter: /.*/, namespace: "runtime-stub" }, (args) => {
              if (args.path === "react") {
                return {
                  contents:
                    "export function useEffect() {} export function useMemo(fn) { return fn() } export function useRef(v) { return { current: v } }",
                  loader: "js",
                };
              }
              if (args.path === "react/jsx-runtime") {
                return {
                  contents:
                    "export function jsx() { return null } export function jsxs() { return null }",
                  loader: "js",
                };
              }
              if (args.path === "@react-three/fiber") {
                return {
                  contents:
                    "export function useFrame() {} export function useThree() { return () => {} }",
                  loader: "js",
                };
              }
              return {
                contents:
                  "export const DoubleSide = 2; export class MeshStandardMaterial {} export class MeshBasicMaterial {} export class CircleGeometry {} export class CylinderGeometry {} export class Object3D {} export class Vector3 {} export class Quaternion {}",
                loader: "js",
              };
            });
          },
        },
      ],
    });

    const code = result.outputFiles[0].text;
    const dataUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`;
    const loaded: unknown = await import(dataUrl);
    if (!isWeatherMod(loaded)) throw new Error("Invalid WeatherAndPuddles module");
    return loaded;
  })();
  return weatherModPromise;
}

describe("WeatherAndPuddles — computePuddlePlacements", () => {
  it("é 100% determinístico para o mesmo bounds e seed (FNV-1a, zero Math.random)", async () => {
    const weatherMod = await loadWeatherModule();
    const bounds = makeBounds(2, 2);
    const runA = weatherMod.computePuddlePlacements(bounds, 2048);
    const runB = weatherMod.computePuddlePlacements(bounds, 2048);

    assert.deepEqual(runA, runB);
    assert.ok(runA.length >= 8 && runA.length <= 14);
  });

  it("produz distribuições distintas e determinísticas para seeds diferentes", async () => {
    const weatherMod = await loadWeatherModule();
    const bounds = makeBounds(2, 3);
    const runA = weatherMod.computePuddlePlacements(bounds, 1001);
    const runB = weatherMod.computePuddlePlacements(bounds, 9009);

    assert.notDeepEqual(runA, runB);
  });

  it("nenhuma poça invade o retângulo do tabuleiro (clearance >= 0.4) em grades 1x2, 2x2, 2x3 e 3x3", async () => {
    const weatherMod = await loadWeatherModule();
    const grids: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [2, 2],
      [2, 3],
      [3, 3],
    ];

    for (const [cols, rows] of grids) {
      const bounds = makeBounds(cols, rows);
      const puddles = weatherMod.computePuddlePlacements(bounds, 2048);

      assert.ok(
        puddles.length >= 8 && puddles.length <= 14,
        `quantidade fora de [8, 14] para ${cols}x${rows}: ${puddles.length}`,
      );

      const expectedY = Math.round((OUTSKIRTS_GROUND_Y + 0.006) * 1000) / 1000;

      for (const puddle of puddles) {
        const [x, y, z] = puddle.position;
        assert.ok(
          Math.abs(y - expectedY) < 1e-6,
          `poça ${puddle.id} fora do plano esperado: y=${y}, esperado=${expectedY}`,
        );
        assert.ok(
          puddle.radius >= 0.65 && puddle.radius <= 1.55,
          `raio da poça ${puddle.id} fora de [0.65, 1.55]: ${puddle.radius}`,
        );

        const centerClearance = computeBoardClearance(x, z, bounds);
        assert.ok(
          centerClearance >= 0.4,
          `poça ${puddle.id} em ${cols}x${rows} invadiu tabuleiro: clearance=${centerClearance}`,
        );
        assert.ok(
          centerClearance - puddle.radius >= 0.4,
          `borda da poça ${puddle.id} em ${cols}x${rows} aproximou-se demais do tabuleiro: edgeClearance=${centerClearance - puddle.radius}`,
        );
      }
    }
  });

  it("respeita centros deslocados (não-zero) mantendo margem segura >= 0.4", async () => {
    const weatherMod = await loadWeatherModule();
    const shifted = makeBounds(2, 2, 5.0, 14.0, -8.5);
    const puddles = weatherMod.computePuddlePlacements(shifted, 777);

    assert.ok(puddles.length >= 8 && puddles.length <= 14);

    for (const puddle of puddles) {
      const clearance = computeBoardClearance(puddle.position[0], puddle.position[2], shifted);
      assert.ok(
        clearance >= 0.4,
        `poça deslocada ${puddle.id} invadiu tabuleiro: clearance=${clearance}`,
      );
      assert.ok(
        clearance - puddle.radius >= 0.4,
        `borda da poça deslocada ${puddle.id} invadiu margem: ${clearance - puddle.radius}`,
      );
    }
  });

  it("gera ids únicos e raios variados dentro dos limites especificados", async () => {
    const weatherMod = await loadWeatherModule();
    const bounds = makeBounds(2, 2);
    const puddles = weatherMod.computePuddlePlacements(bounds, 4242);
    const ids = new Set(puddles.map((p) => p.id));
    assert.equal(ids.size, puddles.length);

    const minR = Math.min(...puddles.map((p) => p.radius));
    const maxR = Math.max(...puddles.map((p) => p.radius));
    assert.ok(minR >= 0.65 && maxR <= 1.55);
    assert.ok(maxR - minR > 0.15, "esperada variação orgânica entre os raios das poças");
  });
});
