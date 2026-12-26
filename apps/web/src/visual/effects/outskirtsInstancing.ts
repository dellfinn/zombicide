import * as THREE from "three";
import { fnv1a32, type OutskirtsPlacement, type OutskirtsTorchLight } from "./outskirtsLayout.ts";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials.ts";

export interface OutskirtsPlacementGroup {
  readonly modelUrl: string;
  readonly placements: readonly OutskirtsPlacement[];
}

export interface TemplateSubmesh {
  readonly index: number;
  readonly name: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly localMatrix: THREE.Matrix4;
}

export interface OutskirtsLightDecalSpec {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly radius: number;
  readonly color: string;
  readonly intensity: number;
  readonly phase: number;
}

interface LocalWindowSpec {
  readonly localPos: readonly [number, number, number];
  readonly rotY: number;
  readonly width: number;
  readonly height: number;
}

export interface ResolvedWindowGlow {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly rotationY: number;
  readonly width: number;
  readonly height: number;
  readonly phase: number;
  readonly speedA: number;
  readonly speedB: number;
}

export const OUTSKIRTS_WINDOW_GLOW_COLOR = "#ff8c3a";
export const OUTSKIRTS_WINDOW_GLOW_INTENSITY = 1.75;
export const OUTSKIRTS_LIGHT_DECAL_Y_OFFSET = 0.025;
export const OUTSKIRTS_LIGHT_DECAL_RADIUS_SCALE = 0.58;

/**
 * Local-space window positions aligned to the actual post-`finalize_and_ground`
 * recessed `_Void` faces in `apps/web/public/models/outskirts/outskirts_house_ruin_{a,b,c}.glb`
 * (glTF Y-up). Each plane sits +0.008 m in front of the `_Void` face — enough to avoid
 * z-fighting while staying recessed behind the 3D mullions (+0.020 m) and timber frame.
 */
const HOUSE_WINDOW_SPECS: Readonly<Record<string, readonly LocalWindowSpec[]>> = {
  "outskirts_house_ruin_a.glb": [
    { localPos: [-1.008, 1.357, 1.017], rotY: 0, width: 0.34, height: 0.4 },
    { localPos: [1.565, 1.357, -0.186], rotY: Math.PI / 2, width: 0.36, height: 0.4 },
  ],
  "outskirts_house_ruin_b.glb": [
    { localPos: [0.576, 1.497, 1.274], rotY: 0, width: 0.38, height: 0.46 },
    { localPos: [1.239, 1.497, 0.391], rotY: Math.PI / 2, width: 0.32, height: 0.38 },
  ],
  "outskirts_house_ruin_c.glb": [
    { localPos: [-0.172, 0.701, 1.002], rotY: 0, width: 0.32, height: 0.34 },
  ],
};

const FALLBACK_HOUSE_WINDOWS: readonly LocalWindowSpec[] = [
  { localPos: [0.0, 1.25, 1.18], rotY: 0, width: 0.34, height: 0.4 },
];

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_QUAT = new THREE.Quaternion();
const SCRATCH_SCALE = new THREE.Vector3();
const SCRATCH_PLACEMENT_MAT = new THREE.Matrix4();
const SCRATCH_INSTANCE_MAT = new THREE.Matrix4();

/**
 * Groups outskirts placements deterministically by modelUrl while preserving
 * first-seen URL order and original placement order within each group.
 */
export function groupPlacementsByModelUrl(
  placements: readonly OutskirtsPlacement[],
): readonly OutskirtsPlacementGroup[] {
  const map = new Map<string, OutskirtsPlacement[]>();
  for (const placement of placements) {
    const existing = map.get(placement.modelUrl);
    if (existing) {
      existing.push(placement);
    } else {
      map.set(placement.modelUrl, [placement]);
    }
  }
  const groups: OutskirtsPlacementGroup[] = [];
  for (const [modelUrl, list] of map) {
    groups.push({ modelUrl, placements: list });
  }
  return groups;
}

/**
 * Computes the world-space transform matrix for a single outskirts placement,
 * applying OUTSKIRTS_GROUND_Y, rotationY, and uniform scale.
 */
export function composePlacementMatrix(
  placement: OutskirtsPlacement,
  target: THREE.Matrix4 = new THREE.Matrix4(),
): THREE.Matrix4 {
  SCRATCH_POS.set(
    placement.position[0],
    placement.position[1] + OUTSKIRTS_GROUND_Y,
    placement.position[2],
  );
  SCRATCH_QUAT.setFromAxisAngle(Y_AXIS, placement.rotationY);
  SCRATCH_SCALE.set(placement.scale, placement.scale, placement.scale);
  return target.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
}

function isBufferGeometry(value: unknown): value is THREE.BufferGeometry {
  return value instanceof THREE.BufferGeometry;
}

function isMaterialOrArray(value: unknown): value is THREE.Material | THREE.Material[] {
  return (
    value instanceof THREE.Material ||
    (Array.isArray(value) && value.every((item) => item instanceof THREE.Material))
  );
}

/**
 * Extracts every Mesh inside a loaded GLB template along with its accumulated
 * transform relative to the template root. Geometries and materials are shared
 * directly (zero cloning).
 */
export function extractTemplateSubmeshes(template: THREE.Object3D): readonly TemplateSubmesh[] {
  template.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(template.matrixWorld).invert();
  const submeshes: TemplateSubmesh[] = [];
  let index = 0;

  template.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geometry: unknown = obj.geometry;
    if (!isBufferGeometry(geometry)) return;
    const material: unknown = obj.material;
    if (!isMaterialOrArray(material)) return;

    const localMatrix = new THREE.Matrix4().multiplyMatrices(rootInverse, obj.matrixWorld);
    submeshes.push({
      index,
      name: obj.name || `submesh-${index}`,
      geometry,
      material,
      localMatrix,
    });
    index += 1;
  });

  return submeshes;
}

function createSubmeshInstancedMesh(
  modelUrl: string,
  submesh: TemplateSubmesh,
  placements: readonly OutskirtsPlacement[],
): THREE.InstancedMesh {
  const instanced = new THREE.InstancedMesh(submesh.geometry, submesh.material, placements.length);
  instanced.name = `outskirts-instanced:${modelUrl}#${submesh.index}`;
  const category = placements[0]?.category;
  instanced.castShadow = category === "house" || category === "wall";
  instanced.receiveShadow = true;
  instanced.matrixAutoUpdate = false;
  instanced.updateMatrix();

  for (let i = 0; i < placements.length; i++) {
    composePlacementMatrix(placements[i], SCRATCH_PLACEMENT_MAT);
    SCRATCH_INSTANCE_MAT.multiplyMatrices(SCRATCH_PLACEMENT_MAT, submesh.localMatrix);
    instanced.setMatrixAt(i, SCRATCH_INSTANCE_MAT);
  }

  instanced.instanceMatrix.needsUpdate = true;
  instanced.computeBoundingBox();
  instanced.computeBoundingSphere();
  return instanced;
}

/**
 * Builds one THREE.InstancedMesh per (modelUrl, submeshIndex) across all grouped
 * placements. Shared template geometries and materials are never cloned.
 */
export function buildOutskirtsInstancedMeshes(
  groups: readonly OutskirtsPlacementGroup[],
  templatesByUrl: ReadonlyMap<string, THREE.Object3D | null>,
): readonly THREE.InstancedMesh[] {
  const meshes: THREE.InstancedMesh[] = [];

  for (const group of groups) {
    if (group.placements.length === 0) continue;
    const template = templatesByUrl.get(group.modelUrl);
    if (!template) continue;
    const submeshes = extractTemplateSubmeshes(template);
    for (const submesh of submeshes) {
      meshes.push(createSubmeshInstancedMesh(group.modelUrl, submesh, group.placements));
    }
  }

  return meshes;
}

/**
 * Disposes only the InstancedMesh GPU instance buffers without disposing the
 * shared geometries or materials owned by the template cache.
 */
export function disposeInstancedMeshes(meshes: readonly THREE.InstancedMesh[]): void {
  for (const mesh of meshes) {
    mesh.dispose();
  }
}

/**
 * Pure helper computing world-space emissive window glow transforms for all ruined houses.
 */
export function computeHouseWindowGlows(
  placements: readonly OutskirtsPlacement[],
): readonly ResolvedWindowGlow[] {
  const resolved: ResolvedWindowGlow[] = [];

  for (const placement of placements) {
    if (placement.category !== "house") continue;
    const specs = HOUSE_WINDOW_SPECS[placement.modelFile] ?? FALLBACK_HOUSE_WINDOWS;
    const cosY = Math.cos(placement.rotationY);
    const sinY = Math.sin(placement.rotationY);
    const s = placement.scale;

    for (let idx = 0; idx < specs.length; idx++) {
      const spec = specs[idx];
      const lx = spec.localPos[0] * s;
      const ly = spec.localPos[1] * s;
      const lz = spec.localPos[2] * s;

      // Three.js Y-axis rotation: x' = x*cos + z*sin, z' = -x*sin + z*cos
      const wx = placement.position[0] + lx * cosY + lz * sinY;
      const wy = placement.position[1] + OUTSKIRTS_GROUND_Y + ly;
      const wz = placement.position[2] - lx * sinY + lz * cosY;

      const h = fnv1a32(`win:${placement.id}:${idx}`, 4099);
      const phase = ((h & 0xffff) / 0xffff) * Math.PI * 2;
      const speedA = 1.6 + (((h >>> 16) & 0xff) / 255) * 1.1;
      const speedB = 4.1 + (((h >>> 24) & 0xff) / 255) * 2.2;

      resolved.push({
        id: `${placement.id}:win:${idx}`,
        position: [wx, wy, wz],
        rotationY: placement.rotationY + spec.rotY,
        width: spec.width * s,
        height: spec.height * s,
        phase,
        speedA,
        speedB,
      });
    }
  }

  return resolved;
}

/**
 * Pure helper projecting static outskirts torch/brazier lights onto warm ground
 * halo decals (replacing expensive PBR PointLights with 1 instanced draw call).
 */
export function computeOutskirtsLightDecals(
  lights: readonly OutskirtsTorchLight[],
): readonly OutskirtsLightDecalSpec[] {
  const decals: OutskirtsLightDecalSpec[] = [];
  for (let i = 0; i < lights.length; i++) {
    const light = lights[i];
    decals.push({
      id: `decal:${light.id}`,
      position: [
        light.position[0],
        OUTSKIRTS_GROUND_Y + OUTSKIRTS_LIGHT_DECAL_Y_OFFSET,
        light.position[2],
      ],
      radius: Math.max(1.5, light.distance * OUTSKIRTS_LIGHT_DECAL_RADIUS_SCALE),
      color: light.color,
      intensity: Math.max(0.25, light.intensity / 14.0),
      phase: i * 2.17,
    });
  }
  return decals;
}
