import { MeshStandardNodeMaterial } from "three/webgpu";
import {
  abs,
  atan,
  clamp,
  cos,
  dot,
  float,
  floor,
  fract,
  length,
  positionWorld,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";
import type { BoardBounds } from "../board";
import { computeBoardClearance, fnv1a32 } from "./outskirtsLayout";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials";

export interface PuddlePlacement {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly radius: number;
  readonly rotationY: number;
  readonly aspectRatio: number;
  readonly seedOffset: number;
}

export const PUDDLE_Y_OFFSET = 0.006;
export const PUDDLE_MIN_COUNT = 8;
export const PUDDLE_MAX_COUNT = 14;
export const PUDDLE_MIN_RADIUS = 0.65;
export const PUDDLE_MAX_RADIUS = 1.55;
export const PUDDLE_MIN_BOARD_CLEARANCE = 0.4;

export function hashRange(key: string, seed: number, min: number, max: number): number {
  const unit = (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000;
  return min + (max - min) * unit;
}

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function clampOutsideBoard(
  x: number,
  z: number,
  bounds: BoardBounds,
  minClearance: number,
): readonly [number, number] {
  if (computeBoardClearance(x, z, bounds) >= minClearance) return [x, z];
  const vx = x - bounds.center[0];
  const vz = z - bounds.center[2];
  const halfW = Math.max(bounds.width / 2, 0.001);
  const halfD = Math.max(bounds.depth / 2, 0.001);
  if (Math.abs(vx) / halfW >= Math.abs(vz) / halfD) {
    return [vx >= 0 ? bounds.maxX + minClearance : bounds.minX - minClearance, z];
  }
  return [x, vz >= 0 ? bounds.maxZ + minClearance : bounds.minZ - minClearance];
}

function computeSideRawXZ(
  side: number,
  t: number,
  bandOut: number,
  bounds: BoardBounds,
): readonly [number, number] {
  if (side === 0) return [bounds.minX - 1.2 + (bounds.width + 2.4) * t, bounds.minZ - bandOut];
  if (side === 1) return [bounds.maxX + bandOut, bounds.minZ - 1.2 + (bounds.depth + 2.4) * t];
  if (side === 2) return [bounds.minX - 1.2 + (bounds.width + 2.4) * t, bounds.maxZ + bandOut];
  return [bounds.minX - bandOut, bounds.minZ - 1.2 + (bounds.depth + 2.4) * t];
}

function nudgeAwayFromExisting(
  rawX: number,
  rawZ: number,
  radius: number,
  key: string,
  baseSeed: number,
  placements: readonly PuddlePlacement[],
): readonly [number, number] {
  let x = rawX;
  let z = rawZ;
  for (const prev of placements) {
    const dx = x - prev.position[0];
    const dz = z - prev.position[2];
    const dist = Math.hypot(dx, dz);
    const minDist = (radius + prev.radius) * 0.92;
    if (dist < minDist) {
      const push = minDist - dist + 0.18;
      const angle =
        dist > 1e-4 ? Math.atan2(dz, dx) : hashRange(`${key}:ang`, baseSeed, 0, Math.PI * 2);
      x += Math.cos(angle) * push;
      z += Math.sin(angle) * push;
    }
  }
  return [x, z];
}

export function computePuddlePlacements(
  bounds: BoardBounds,
  seed = 2048,
): readonly PuddlePlacement[] {
  const baseSeed = fnv1a32(
    `puddles:${bounds.cols}x${bounds.rows}:${bounds.width.toFixed(2)}:${bounds.depth.toFixed(2)}:${seed}`,
    seed,
  );
  const perimeterCount = Math.round((2 * (bounds.width + bounds.depth)) / 4.2);
  const count = Math.max(
    PUDDLE_MIN_COUNT,
    Math.min(PUDDLE_MAX_COUNT, perimeterCount + (baseSeed % 3) - 1),
  );
  const puddleY = roundCoord(OUTSKIRTS_GROUND_Y + PUDDLE_Y_OFFSET);
  const placements: PuddlePlacement[] = [];

  for (let i = 0; i < count; i++) {
    const key = `puddle_${i}`;
    const radius = roundCoord(
      hashRange(`${key}:r`, baseSeed, PUDDLE_MIN_RADIUS, PUDDLE_MAX_RADIUS),
    );
    const side = (i + (baseSeed % 4)) % 4;
    const slotsOnSide = Math.max(1, Math.ceil((count - (i % 4)) / 4));
    const baseT = (Math.floor(i / 4) + 0.5) / slotsOnSide;
    const t = Math.max(0.06, Math.min(0.94, baseT + hashRange(`${key}:t`, baseSeed, -0.14, 0.14)));
    const minCenterClearance = radius + PUDDLE_MIN_BOARD_CLEARANCE + 0.15;
    const bandOut = hashRange(
      `${key}:out`,
      baseSeed,
      minCenterClearance,
      minCenterClearance + 2.45,
    );

    const [sx, sz] = computeSideRawXZ(side, t, bandOut, bounds);
    const [nx, nz] = nudgeAwayFromExisting(sx, sz, radius, key, baseSeed, placements);
    const [safeX, safeZ] = clampOutsideBoard(nx, nz, bounds, minCenterClearance);

    placements.push({
      id: key,
      position: [roundCoord(safeX), puddleY, roundCoord(safeZ)],
      radius,
      rotationY: roundCoord(hashRange(`${key}:rot`, baseSeed, 0, Math.PI * 2)),
      aspectRatio: roundCoord(hashRange(`${key}:a`, baseSeed, 0.76, 1.0)),
      seedOffset: roundCoord(hashRange(`${key}:so`, baseSeed, 0, 100)),
    });
  }
  return placements;
}

type TslNode = typeof positionWorld.xz;

function puddleHash(p: TslNode) {
  return fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123));
}

function puddleRippleLayer(
  worldXZ: TslNode,
  uTime: ReturnType<typeof uniform<number>>,
  scale: number,
  speed: number,
) {
  const g = worldXZ.mul(scale);
  const id = floor(g);
  const f = fract(g).sub(0.5);
  const rnd = puddleHash(id);
  const center = vec2(puddleHash(id.add(13.7)), puddleHash(id.add(47.3)))
    .sub(0.5)
    .mul(0.48);
  const phase = fract(uTime.mul(speed).add(rnd.mul(6.2831)));
  const ring = float(1.0).sub(
    smoothstep(0.0, 0.036, abs(length(f.sub(center)).sub(phase.mul(0.46)))),
  );
  const fadeOut = float(1.0).sub(phase);
  return ring
    .mul(fadeOut)
    .mul(fadeOut)
    .mul(smoothstep(0.0, 0.08, phase));
}

export function createPuddleMaterial(timeUniform: { value: number }): MeshStandardNodeMaterial {
  const uTime = uniform(timeUniform.value);
  const descriptor = Object.getOwnPropertyDescriptor(timeUniform, "value");
  if (!descriptor || descriptor.configurable !== false) {
    Object.defineProperty(timeUniform, "value", {
      get: () => uTime.value,
      set: (next: number) => {
        uTime.value = next;
      },
      configurable: true,
      enumerable: true,
    });
  }

  const mat = new MeshStandardNodeMaterial({
    color: "#19222e",
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const pLocal = uv().mul(2.0).sub(1.0);
  const pAng = atan(pLocal.y, pLocal.x);
  const wSeed = positionWorld.x.mul(0.43).add(positionWorld.z.mul(0.37));
  const edgeNoise = sin(pAng.mul(3.0).add(wSeed))
    .mul(0.13)
    .add(cos(pAng.mul(5.0).sub(wSeed.mul(1.4))).mul(0.08))
    .add(sin(pAng.mul(7.0).add(wSeed.mul(2.1))).mul(0.05));
  const pMask = float(1.0).sub(smoothstep(edgeNoise.add(0.6), edgeNoise.add(0.96), length(pLocal)));

  const ripples = clamp(
    puddleRippleLayer(positionWorld.xz, uTime, 1.35, 0.58)
      .mul(0.7)
      .add(puddleRippleLayer(positionWorld.xz.add(vec2(3.7, -2.1)), uTime, 1.85, 0.72).mul(0.55))
      .add(puddleRippleLayer(positionWorld.xz.add(vec2(-5.3, 4.4)), uTime, 2.35, 0.86).mul(0.45)),
    0.0,
    1.0,
  );

  mat.roughnessNode = clamp(float(0.08).add(ripples.mul(0.16)), 0.06, 0.32);
  mat.emissiveNode = vec3(0.36, 0.48, 0.62).mul(ripples).mul(0.24).mul(pMask);
  mat.opacityNode = pMask.mul(float(0.72).add(ripples.mul(0.14)));

  return mat;
}
