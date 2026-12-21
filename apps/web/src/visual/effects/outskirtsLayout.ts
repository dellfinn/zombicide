import type { BoardBounds } from "../board/types.ts";
import {
  HOUSE_MODELS,
  LIGHT_MODELS,
  PROP_MODELS,
  WALL_MODELS,
  buildHouseAndWallAnchors,
  buildPropAndLightAnchors,
  type PlacementAnchor,
} from "./outskirtsAnchors.ts";
import { resolveOutskirtsOverlaps, type OutskirtsExclusionZone } from "./outskirtsCollision.ts";

export {
  DEFAULT_OUTSKIRTS_FOOTPRINT,
  OUTSKIRTS_MODEL_FOOTPRINTS,
  type OutskirtsModelFootprint,
} from "./outskirtsAnchors.ts";
export {
  OUTSKIRTS_BOARD_FOOTPRINT_GAP,
  OUTSKIRTS_MIN_ITEM_GAP,
  computeBoardObb,
  computeObbMtv,
  computeObbOverlapDepth,
  computePlacementObb,
  getOutskirtsModelFootprint,
  resolveOutskirtsOverlaps,
  validateOutskirtsPlacements,
  type ObbCornersXZ,
  type ObbMtv,
  type OutskirtsBoardViolation,
  type OutskirtsExclusionZone,
  type OutskirtsOverlapViolation,
  type OutskirtsValidationOptions,
  type OutskirtsValidationResult,
  type Vec2XZ,
} from "./outskirtsCollision.ts";

export type OutskirtsCategory = "house" | "wall" | "prop" | "light";

export interface OutskirtsPlacement {
  readonly id: string;
  readonly modelFile: string;
  readonly modelUrl: string;
  readonly category: OutskirtsCategory;
  readonly position: readonly [number, number, number];
  readonly rotationY: number;
  readonly scale: number;
  readonly emitsLight: boolean;
}

export interface OutskirtsTorchLight {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly color: string;
  readonly intensity: number;
  readonly distance: number;
}

export const OUTSKIRTS_MODEL_BASE_URL = "/models/outskirts";
export const OUTSKIRTS_SAFETY_MARGIN = 1.35;
export const OUTSKIRTS_MAX_LIGHTS = 4;
export const OUTSKIRTS_TORCH_COLOR = "#ff8b38";

interface AnchorGroupSpec {
  readonly anchors: readonly PlacementAnchor[];
  readonly models: readonly string[];
  readonly category: OutskirtsCategory;
  readonly jitter: number;
  readonly rotJitter: number | null;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly emitsLight: boolean;
  readonly minClearance: number;
}

export function fnv1a32(input: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.codePointAt(i) ?? 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function hashRange(key: string, seed: number, min: number, max: number): number {
  return min + (max - min) * ((fnv1a32(key, seed) & 0x00ffffff) / 0x01000000);
}

export function computeBoardClearance(x: number, z: number, bounds: BoardBounds): number {
  const dx = Math.max(bounds.minX - x, x - bounds.maxX);
  const dz = Math.max(bounds.minZ - z, z - bounds.maxZ);
  return Math.max(dx, dz);
}

function clampOutsideMargin(
  x: number,
  z: number,
  bounds: BoardBounds,
  minClearance: number,
): readonly [number, number] {
  if (computeBoardClearance(x, z, bounds) >= minClearance) return [x, z];
  const vx = x - bounds.center[0];
  const vz = z - bounds.center[2];
  if (
    Math.abs(vx) / Math.max(bounds.width / 2, 0.001) >=
    Math.abs(vz) / Math.max(bounds.depth / 2, 0.001)
  ) {
    return [vx >= 0 ? bounds.maxX + minClearance : bounds.minX - minClearance, z];
  }
  return [x, vz >= 0 ? bounds.maxZ + minClearance : bounds.minZ - minClearance];
}

const roundCoord = (value: number): number => Math.round(value * 1000) / 1000;

function appendAnchorGroup(
  spec: AnchorGroupSpec,
  baseSeed: number,
  scaleRef: number,
  bounds: BoardBounds,
  out: OutskirtsPlacement[],
): void {
  const minClearance = Math.max(spec.minClearance, OUTSKIRTS_SAFETY_MARGIN);
  for (const a of spec.anchors) {
    const jx = hashRange(`${a.key}:x`, baseSeed, -spec.jitter, spec.jitter);
    const jz = hashRange(`${a.key}:z`, baseSeed, -spec.jitter, spec.jitter);
    const rot =
      spec.rotJitter !== null
        ? (a.baseRot ?? 0) + hashRange(`${a.key}:r`, baseSeed, -spec.rotJitter, spec.rotJitter)
        : hashRange(`${a.key}:r`, baseSeed, 0, Math.PI * 2);
    const sc = scaleRef * hashRange(`${a.key}:s`, baseSeed, spec.scaleMin, spec.scaleMax);
    const [safeX, safeZ] = clampOutsideMargin(a.x + jx, a.z + jz, bounds, minClearance);
    const modelFile = spec.models[a.modelIdx];
    out.push({
      id: a.key,
      modelFile,
      modelUrl: `${OUTSKIRTS_MODEL_BASE_URL}/${modelFile}`,
      category: spec.category,
      position: [roundCoord(safeX), 0, roundCoord(safeZ)],
      rotationY: roundCoord(rot),
      scale: roundCoord(sc),
      emitsLight: spec.emitsLight,
    });
  }
}

export function computeOutskirtsPlacements(
  bounds: BoardBounds,
  seed = 1337,
  exclusionZones: readonly OutskirtsExclusionZone[] = [],
): readonly OutskirtsPlacement[] {
  const baseSeed = fnv1a32(
    `${bounds.cols}x${bounds.rows}:${bounds.width.toFixed(2)}:${bounds.depth.toFixed(2)}:${seed}`,
    seed,
  );
  const scaleRef = Math.max(0.85, Math.min(1.25, bounds.tileSize / 5.0));
  const { houses, walls } = buildHouseAndWallAnchors(bounds);
  const { props, lights } = buildPropAndLightAnchors(bounds, OUTSKIRTS_MAX_LIGHTS);
  const groups: readonly AnchorGroupSpec[] = [
    {
      anchors: houses,
      models: HOUSE_MODELS,
      category: "house",
      jitter: 0.45,
      rotJitter: 0.18,
      scaleMin: 0.92,
      scaleMax: 1.08,
      emitsLight: false,
      minClearance: 3.0,
    },
    {
      anchors: walls,
      models: WALL_MODELS,
      category: "wall",
      jitter: 0.35,
      rotJitter: 0.22,
      scaleMin: 0.88,
      scaleMax: 1.12,
      emitsLight: false,
      minClearance: 1.85,
    },
    {
      anchors: props,
      models: PROP_MODELS,
      category: "prop",
      jitter: 0.4,
      rotJitter: null,
      scaleMin: 0.85,
      scaleMax: 1.15,
      emitsLight: false,
      minClearance: 1.75,
    },
    {
      anchors: lights,
      models: LIGHT_MODELS,
      category: "light",
      jitter: 0.22,
      rotJitter: null,
      scaleMin: 0.94,
      scaleMax: 1.06,
      emitsLight: true,
      minClearance: 1.65,
    },
  ];
  const raw: OutskirtsPlacement[] = [];
  for (const group of groups) appendAnchorGroup(group, baseSeed, scaleRef, bounds, raw);
  return resolveOutskirtsOverlaps(raw, bounds, OUTSKIRTS_SAFETY_MARGIN, { exclusionZones });
}

export function extractOutskirtsLights(
  placements: readonly OutskirtsPlacement[],
): readonly OutskirtsTorchLight[] {
  const lights: OutskirtsTorchLight[] = [];
  for (const item of placements) {
    if (!item.emitsLight) continue;
    if (lights.length >= OUTSKIRTS_MAX_LIGHTS) break;
    const isBrazier = item.modelFile.includes("brazier");
    lights.push({
      id: `light:${item.id}`,
      position: [item.position[0], isBrazier ? 1.15 : 1.55, item.position[2]],
      color: OUTSKIRTS_TORCH_COLOR,
      intensity: isBrazier ? 14.0 : 11.0,
      distance: isBrazier ? 10.5 : 9.2,
    });
  }
  return lights;
}
