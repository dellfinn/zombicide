import * as THREE from "three";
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

const PUDDLE_RIPPLE_GLSL = `#include <common>
uniform float uTime;
varying vec2 vPuddleUv;
varying vec3 vPuddleWorld;
float puddleHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float puddleRippleLayer(vec2 worldXZ, float time, float scale, float speed) {
  vec2 g = worldXZ * scale; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  float rnd = puddleHash(id);
  vec2 center = (vec2(puddleHash(id + 13.7), puddleHash(id + 47.3)) - 0.5) * 0.48;
  float phase = fract(time * speed + rnd * 6.2831);
  float ring = 1.0 - smoothstep(0.0, 0.036, abs(length(f - center) - phase * 0.46));
  return ring * (1.0 - phase) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
}`;

const PUDDLE_ROUGHNESS_GLSL = `#include <roughnessmap_fragment>
vec2 _pLocal = vPuddleUv * 2.0 - 1.0;
float _pAng = atan(_pLocal.y, _pLocal.x);
float _wSeed = vPuddleWorld.x * 0.43 + vPuddleWorld.z * 0.37;
float _edgeNoise = 0.13 * sin(_pAng * 3.0 + _wSeed) + 0.08 * cos(_pAng * 5.0 - _wSeed * 1.4) + 0.05 * sin(_pAng * 7.0 + _wSeed * 2.1);
float _pMask = 1.0 - smoothstep(0.60 + _edgeNoise, 0.96 + _edgeNoise, length(_pLocal));
if (_pMask < 0.01) discard;
float _ripples = clamp(puddleRippleLayer(vPuddleWorld.xz, uTime, 1.35, 0.58) * 0.7 + puddleRippleLayer(vPuddleWorld.xz + vec2(3.7, -2.1), uTime, 1.85, 0.72) * 0.55 + puddleRippleLayer(vPuddleWorld.xz + vec2(-5.3, 4.4), uTime, 2.35, 0.86) * 0.45, 0.0, 1.0);
roughnessFactor = clamp(roughnessFactor + _ripples * 0.16, 0.06, 0.32);`;

const PUDDLE_DITHER_GLSL = `#include <dithering_fragment>
gl_FragColor.rgb += vec3(0.36, 0.48, 0.62) * _ripples * 0.24 * _pMask;
gl_FragColor.a = _pMask * (0.72 + _ripples * 0.14);`;

export function createPuddleMaterial(timeUniform: { value: number }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: "#19222e",
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vPuddleUv;\nvarying vec3 vPuddleWorld;",
      )
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvPuddleUv = uv;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvPuddleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", PUDDLE_RIPPLE_GLSL)
      .replace("#include <roughnessmap_fragment>", PUDDLE_ROUGHNESS_GLSL)
      .replace("#include <dithering_fragment>", PUDDLE_DITHER_GLSL);
  };
  mat.customProgramCacheKey = () => "poe-reflective-puddle-v1";
  return mat;
}
