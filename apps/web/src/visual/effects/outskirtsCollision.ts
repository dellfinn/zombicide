import type { BoardBounds } from "../board/types.ts";
import {
  DEFAULT_OUTSKIRTS_FOOTPRINT,
  OUTSKIRTS_MODEL_FOOTPRINTS,
  type OutskirtsModelFootprint,
} from "./outskirtsAnchors.ts";
import type { OutskirtsCategory, OutskirtsPlacement } from "./outskirtsLayout.ts";

export type Vec2XZ = readonly [number, number];
export type ObbCornersXZ = readonly [Vec2XZ, Vec2XZ, Vec2XZ, Vec2XZ];

export interface ObbMtv {
  readonly overlap: number;
  readonly nx: number;
  readonly nz: number;
}

export interface OutskirtsOverlapViolation {
  readonly idA: string;
  readonly modelA: string;
  readonly idB: string;
  readonly modelB: string;
  readonly overlap: number;
}

export interface OutskirtsBoardViolation {
  readonly id: string;
  readonly modelFile: string;
  readonly invasion: number;
}

export interface OutskirtsValidationResult {
  readonly ok: boolean;
  readonly overlaps: readonly OutskirtsOverlapViolation[];
  readonly boardInvasions: readonly OutskirtsBoardViolation[];
}

export interface OutskirtsExclusionZone {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface OutskirtsValidationOptions {
  readonly minItemGap?: number;
  readonly minBoardGap?: number;
  readonly footprints?: Readonly<Record<string, OutskirtsModelFootprint>>;
  readonly exclusionZones?: readonly OutskirtsExclusionZone[];
}

export const OUTSKIRTS_MIN_ITEM_GAP = 0.35;
export const OUTSKIRTS_BOARD_FOOTPRINT_GAP = 0.35;

const CATEGORY_PRIORITY: Readonly<Record<OutskirtsCategory, number>> = {
  house: 0,
  wall: 1,
  light: 2,
  prop: 3,
};

const MAX_RESOLVE_ITERATIONS = 36;
const RESOLVE_EPSILON = 0.02;

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function getOutskirtsModelFootprint(
  modelFile: string,
  footprints: Readonly<Record<string, OutskirtsModelFootprint>> = OUTSKIRTS_MODEL_FOOTPRINTS,
): OutskirtsModelFootprint {
  return footprints[modelFile] ?? DEFAULT_OUTSKIRTS_FOOTPRINT;
}

export function computePlacementObb(
  placement: Pick<OutskirtsPlacement, "modelFile" | "position" | "rotationY" | "scale">,
  pad = 0,
  footprints: Readonly<Record<string, OutskirtsModelFootprint>> = OUTSKIRTS_MODEL_FOOTPRINTS,
): ObbCornersXZ {
  const fp = getOutskirtsModelFootprint(placement.modelFile, footprints);
  const hx = fp.halfX * placement.scale + pad;
  const hz = fp.halfZ * placement.scale + pad;
  const cos = Math.cos(placement.rotationY);
  const sin = Math.sin(placement.rotationY);
  const cx = placement.position[0];
  const cz = placement.position[2];

  // Three.js Y-axis rotation: x' = x*cos + z*sin, z' = -x*sin + z*cos
  return [
    [cx - hx * cos - hz * sin, cz + hx * sin - hz * cos],
    [cx + hx * cos - hz * sin, cz - hx * sin - hz * cos],
    [cx + hx * cos + hz * sin, cz - hx * sin + hz * cos],
    [cx - hx * cos + hz * sin, cz + hx * sin + hz * cos],
  ];
}

export function computeBoardObb(bounds: BoardBounds, pad = 0): ObbCornersXZ {
  const minX = bounds.minX - pad;
  const maxX = bounds.maxX + pad;
  const minZ = bounds.minZ - pad;
  const maxZ = bounds.maxZ + pad;
  return [
    [minX, minZ],
    [maxX, minZ],
    [maxX, maxZ],
    [minX, maxZ],
  ];
}

function projectPoly(poly: ObbCornersXZ, nx: number, nz: number): readonly [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, z] of poly) {
    const d = x * nx + z * nz;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function polyCenter(poly: ObbCornersXZ): Vec2XZ {
  return [
    (poly[0][0] + poly[1][0] + poly[2][0] + poly[3][0]) * 0.25,
    (poly[0][1] + poly[1][1] + poly[2][1] + poly[3][1]) * 0.25,
  ];
}

/**
 * 2D Separating Axis Theorem (SAT) overlap test for two convex quads (OBBs) in XZ.
 * Returns the Minimum Translation Vector pointing from A toward B, or null if separated.
 */
export function computeObbMtv(cornersA: ObbCornersXZ, cornersB: ObbCornersXZ): ObbMtv | null {
  let minOverlap = Infinity;
  let bestNx = 1;
  let bestNz = 0;

  const polys: readonly [ObbCornersXZ, ObbCornersXZ] = [cornersA, cornersB];
  for (const poly of polys) {
    for (let i = 0; i < 2; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % 4];
      const ex = p2[0] - p1[0];
      const ez = p2[1] - p1[1];
      const len = Math.hypot(ex, ez);
      if (len < 1e-8) continue;
      const nx = -ez / len;
      const nz = ex / len;

      const [minA, maxA] = projectPoly(cornersA, nx, nz);
      const [minB, maxB] = projectPoly(cornersB, nx, nz);
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestNx = nx;
        bestNz = nz;
      }
    }
  }

  const [ax, az] = polyCenter(cornersA);
  const [bx, bz] = polyCenter(cornersB);
  const dot = (bx - ax) * bestNx + (bz - az) * bestNz;
  if (dot < 0) {
    bestNx = -bestNx;
    bestNz = -bestNz;
  }

  return { overlap: minOverlap, nx: bestNx, nz: bestNz };
}

export function computeObbOverlapDepth(cornersA: ObbCornersXZ, cornersB: ObbCornersXZ): number {
  return computeObbMtv(cornersA, cornersB)?.overlap ?? 0;
}

interface MutablePlacement {
  readonly template: OutskirtsPlacement;
  x: number;
  z: number;
}

function pushOutsideBoardObb(
  item: MutablePlacement,
  bounds: BoardBounds,
  boardObb: ObbCornersXZ,
  minCenterClearance: number,
  footprints: Readonly<Record<string, OutskirtsModelFootprint>>,
): boolean {
  let moved = false;
  const obb = computePlacementObb(
    {
      modelFile: item.template.modelFile,
      position: [item.x, 0, item.z],
      rotationY: item.template.rotationY,
      scale: item.template.scale,
    },
    0,
    footprints,
  );
  const mtv = computeObbMtv(boardObb, obb);
  if (mtv && mtv.overlap > 0) {
    const push = mtv.overlap + RESOLVE_EPSILON;
    item.x += mtv.nx * push;
    item.z += mtv.nz * push;
    moved = true;
  }

  const dx = Math.max(bounds.minX - item.x, item.x - bounds.maxX);
  const dz = Math.max(bounds.minZ - item.z, item.z - bounds.maxZ);
  if (Math.max(dx, dz) < minCenterClearance) {
    const vx = item.x - bounds.center[0];
    const vz = item.z - bounds.center[2];
    if (
      Math.abs(vx) / Math.max(bounds.width / 2, 0.001) >=
      Math.abs(vz) / Math.max(bounds.depth / 2, 0.001)
    ) {
      item.x = vx >= 0 ? bounds.maxX + minCenterClearance : bounds.minX - minCenterClearance;
    } else {
      item.z = vz >= 0 ? bounds.maxZ + minCenterClearance : bounds.minZ - minCenterClearance;
    }
    moved = true;
  }
  return moved;
}

function computeRectObb(
  rect: Pick<OutskirtsExclusionZone, "minX" | "maxX" | "minZ" | "maxZ">,
  pad = 0,
): ObbCornersXZ {
  const minX = rect.minX - pad;
  const maxX = rect.maxX + pad;
  const minZ = rect.minZ - pad;
  const maxZ = rect.maxZ + pad;
  return [
    [minX, minZ],
    [maxX, minZ],
    [maxX, maxZ],
    [minX, maxZ],
  ];
}

function pushOutsideExclusionObbs(
  item: MutablePlacement,
  exclusionObbs: readonly ObbCornersXZ[],
  boardCx: number,
  boardCz: number,
  footprints: Readonly<Record<string, OutskirtsModelFootprint>>,
): boolean {
  let moved = false;
  for (const exObb of exclusionObbs) {
    const obb = computePlacementObb(
      {
        modelFile: item.template.modelFile,
        position: [item.x, 0, item.z],
        rotationY: item.template.rotationY,
        scale: item.template.scale,
      },
      0,
      footprints,
    );
    const mtv = computeObbMtv(exObb, obb);
    if (mtv && mtv.overlap > 0) {
      const push = mtv.overlap + RESOLVE_EPSILON;
      const candX = item.x + mtv.nx * push;
      const candZ = item.z + mtv.nz * push;
      const curDistSq = (item.x - boardCx) ** 2 + (item.z - boardCz) ** 2;
      const candDistSq = (candX - boardCx) ** 2 + (candZ - boardCz) ** 2;
      if (candDistSq >= curDistSq) {
        item.x = candX;
        item.z = candZ;
      } else {
        // Never push an item back toward the board; eject radially outward past the exclusion zone.
        const [exCx, exCz] = polyCenter(exObb);
        const ox = exCx - boardCx;
        const oz = exCz - boardCz;
        const olen = Math.hypot(ox, oz) || 1;
        const step = Math.max(push, 0.75);
        item.x += (ox / olen) * step;
        item.z += (oz / olen) * step;
      }
      moved = true;
    }
  }
  return moved;
}

/**
 * Deterministically separates any overlapping outskirts OBBs and guarantees
 * every rotated footprint stays strictly outside the playable board bounds
 * and any external exclusion zones (such as off-board Vault chambers).
 */
export function resolveOutskirtsOverlaps(
  placements: readonly OutskirtsPlacement[],
  bounds: BoardBounds,
  minCenterClearance: number,
  options: OutskirtsValidationOptions = {},
): readonly OutskirtsPlacement[] {
  const minItemGap = options.minItemGap ?? OUTSKIRTS_MIN_ITEM_GAP;
  const minBoardGap = options.minBoardGap ?? OUTSKIRTS_BOARD_FOOTPRINT_GAP;
  const footprints = options.footprints ?? OUTSKIRTS_MODEL_FOOTPRINTS;
  const exclusionZones = options.exclusionZones ?? [];
  const halfGap = minItemGap * 0.5;
  const boardObb = computeBoardObb(bounds, minBoardGap);
  const exclusionObbs = exclusionZones.map((zone) => computeRectObb(zone, minBoardGap + 0.15));
  const boardCx = bounds.center[0];
  const boardCz = bounds.center[2];

  const items: MutablePlacement[] = placements.map((template) => ({
    template,
    x: template.position[0],
    z: template.position[2],
  }));

  for (let iter = 0; iter < MAX_RESOLVE_ITERATIONS; iter++) {
    let anyMoved = false;

    for (const item of items) {
      if (pushOutsideBoardObb(item, bounds, boardObb, minCenterClearance, footprints)) {
        anyMoved = true;
      }
      if (
        exclusionObbs.length > 0 &&
        pushOutsideExclusionObbs(item, exclusionObbs, boardCx, boardCz, footprints)
      ) {
        anyMoved = true;
      }
    }

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const obbA = computePlacementObb(
          {
            modelFile: a.template.modelFile,
            position: [a.x, 0, a.z],
            rotationY: a.template.rotationY,
            scale: a.template.scale,
          },
          halfGap,
          footprints,
        );
        const obbB = computePlacementObb(
          {
            modelFile: b.template.modelFile,
            position: [b.x, 0, b.z],
            rotationY: b.template.rotationY,
            scale: b.template.scale,
          },
          halfGap,
          footprints,
        );
        const mtv = computeObbMtv(obbA, obbB);
        if (!mtv || mtv.overlap <= 0) continue;

        const push = mtv.overlap + RESOLVE_EPSILON;
        const prioA = CATEGORY_PRIORITY[a.template.category];
        const prioB = CATEGORY_PRIORITY[b.template.category];

        if (prioA < prioB) {
          b.x += mtv.nx * push;
          b.z += mtv.nz * push;
          if (iter >= 8) {
            const ox = b.x - boardCx;
            const oz = b.z - boardCz;
            const olen = Math.hypot(ox, oz) || 1;
            b.x += (ox / olen) * 0.35;
            b.z += (oz / olen) * 0.35;
          }
        } else if (prioB < prioA) {
          a.x -= mtv.nx * push;
          a.z -= mtv.nz * push;
          if (iter >= 8) {
            const ox = a.x - boardCx;
            const oz = a.z - boardCz;
            const olen = Math.hypot(ox, oz) || 1;
            a.x += (ox / olen) * 0.35;
            a.z += (oz / olen) * 0.35;
          }
        } else {
          // Equal priority: move the outer item more so neither gets pushed into the board.
          const distA = Math.hypot(a.x - boardCx, a.z - boardCz);
          const distB = Math.hypot(b.x - boardCx, b.z - boardCz);
          const shareB = distB >= distA ? 0.7 : 0.3;
          const shareA = 1 - shareB;
          a.x -= mtv.nx * push * shareA;
          a.z -= mtv.nz * push * shareA;
          b.x += mtv.nx * push * shareB;
          b.z += mtv.nz * push * shareB;
        }
        anyMoved = true;
      }
    }

    if (!anyMoved) break;
  }

  // Final safety pass against board bounds and exclusion zones.
  for (const item of items) {
    pushOutsideBoardObb(item, bounds, boardObb, minCenterClearance, footprints);
    if (exclusionObbs.length > 0) {
      pushOutsideExclusionObbs(item, exclusionObbs, boardCx, boardCz, footprints);
    }
  }

  const resolved: OutskirtsPlacement[] = [];
  for (const item of items) {
    const t = item.template;
    resolved.push({
      id: t.id,
      modelFile: t.modelFile,
      modelUrl: t.modelUrl,
      category: t.category,
      position: [roundCoord(item.x), t.position[1], roundCoord(item.z)] as const,
      rotationY: t.rotationY,
      scale: t.scale,
      emitsLight: t.emitsLight,
    });
  }
  return resolved;
}

/**
 * Pure validation helper: detects any OBB-vs-OBB overlap, board invasion, or
 * exclusion-zone invasion across a list of outskirts placements.
 */
export function validateOutskirtsPlacements(
  placements: readonly OutskirtsPlacement[],
  bounds: BoardBounds,
  options: OutskirtsValidationOptions = {},
): OutskirtsValidationResult {
  const minItemGap = options.minItemGap ?? 0;
  const minBoardGap = options.minBoardGap ?? 0;
  const footprints = options.footprints ?? OUTSKIRTS_MODEL_FOOTPRINTS;
  const exclusionZones = options.exclusionZones ?? [];
  const halfGap = minItemGap * 0.5;
  const boardObb = computeBoardObb(bounds, minBoardGap);
  const exclusionObbs = exclusionZones.map((zone) => ({
    id: zone.id,
    obb: computeRectObb(zone, minBoardGap),
  }));

  const obbs = placements.map((p) => computePlacementObb(p, halfGap, footprints));
  const rawObbs =
    halfGap === 0 ? obbs : placements.map((p) => computePlacementObb(p, 0, footprints));

  const overlaps: OutskirtsOverlapViolation[] = [];
  const boardInvasions: OutskirtsBoardViolation[] = [];

  for (let i = 0; i < placements.length; i++) {
    const invasion = computeObbOverlapDepth(rawObbs[i], boardObb);
    if (invasion > 1e-4) {
      boardInvasions.push({
        id: placements[i].id,
        modelFile: placements[i].modelFile,
        invasion: roundCoord(invasion),
      });
    }
    for (const ex of exclusionObbs) {
      const exInvasion = computeObbOverlapDepth(rawObbs[i], ex.obb);
      if (exInvasion > 1e-4) {
        boardInvasions.push({
          id: `${placements[i].id}@${ex.id}`,
          modelFile: placements[i].modelFile,
          invasion: roundCoord(exInvasion),
        });
      }
    }
    for (let j = i + 1; j < placements.length; j++) {
      const overlap = computeObbOverlapDepth(obbs[i], obbs[j]);
      if (overlap > 1e-4) {
        overlaps.push({
          idA: placements[i].id,
          modelA: placements[i].modelFile,
          idB: placements[j].id,
          modelB: placements[j].modelFile,
          overlap: roundCoord(overlap),
        });
      }
    }
  }

  return {
    ok: overlaps.length === 0 && boardInvasions.length === 0,
    overlaps,
    boardInvasions,
  };
}
