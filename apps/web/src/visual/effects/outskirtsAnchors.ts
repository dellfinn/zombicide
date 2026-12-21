import type { BoardBounds } from "../board/types.ts";

export interface PlacementAnchor {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly baseRot?: number;
  readonly modelIdx: number;
}

export interface OutskirtsModelFootprint {
  readonly halfX: number;
  readonly halfZ: number;
}

export const DEFAULT_OUTSKIRTS_FOOTPRINT: OutskirtsModelFootprint = {
  halfX: 1.8,
  halfZ: 1.8,
};

/**
 * Ground-truth XZ half-extents (at scale 1.0, Y=0 base) extracted from the
 * GLB meshes in apps/web/public/models/outskirts/*.glb.
 * Kept in sync automatically by scripts/validate-outskirts-overlaps.mjs.
 */
export const OUTSKIRTS_MODEL_FOOTPRINTS: Readonly<Record<string, OutskirtsModelFootprint>> = {
  "outskirts_arch_ruin.glb": { halfX: 1.719, halfZ: 0.692 },
  "outskirts_brazier.glb": { halfX: 0.373, halfZ: 0.373 },
  "outskirts_grave_fence.glb": { halfX: 1.045, halfZ: 0.426 },
  "outskirts_house_ruin_a.glb": { halfX: 1.798, halfZ: 1.629 },
  "outskirts_house_ruin_b.glb": { halfX: 1.508, halfZ: 1.549 },
  "outskirts_house_ruin_c.glb": { halfX: 1.682, halfZ: 1.291 },
  "outskirts_pillar.glb": { halfX: 0.598, halfZ: 0.569 },
  "outskirts_rubble.glb": { halfX: 0.996, halfZ: 0.726 },
  "outskirts_torch.glb": { halfX: 0.195, halfZ: 0.195 },
  "outskirts_tree_dead_a.glb": { halfX: 0.911, halfZ: 0.933 },
  "outskirts_tree_dead_b.glb": { halfX: 1.055, halfZ: 0.901 },
  "outskirts_wall_barricade.glb": { halfX: 1.92, halfZ: 0.777 },
  "outskirts_wall_broken.glb": { halfX: 1.778, halfZ: 0.588 },
  "outskirts_wall_cottage_ruin.glb": { halfX: 1.685, halfZ: 0.495 },
  "outskirts_wall_ossuary.glb": { halfX: 1.8, halfZ: 0.54 },
  "outskirts_wall_portcullis.glb": { halfX: 1.78, halfZ: 0.545 },
  "outskirts_wall_watchtower.glb": { halfX: 1.63, halfZ: 0.641 },
};

export const HOUSE_MODELS = [
  "outskirts_house_ruin_a.glb",
  "outskirts_house_ruin_b.glb",
  "outskirts_house_ruin_c.glb",
] as const;

export const WALL_MODELS = [
  "outskirts_wall_broken.glb",
  "outskirts_arch_ruin.glb",
  "outskirts_pillar.glb",
  "outskirts_rubble.glb",
] as const;

export const PROP_MODELS = [
  "outskirts_tree_dead_a.glb",
  "outskirts_tree_dead_b.glb",
  "outskirts_grave_fence.glb",
] as const;

export const LIGHT_MODELS = ["outskirts_torch.glb", "outskirts_brazier.glb"] as const;

export function buildHouseAndWallAnchors(bounds: BoardBounds) {
  const cx = bounds.center[0];
  const cz = bounds.center[2];
  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const houses: readonly PlacementAnchor[] = [
    { key: "house_nw", x: bounds.minX - 5.4, z: bounds.minZ - 3.8, baseRot: 0.42, modelIdx: 0 },
    { key: "house_sw", x: bounds.minX - 5.5, z: bounds.maxZ + 2.3, baseRot: -0.35, modelIdx: 1 },
    { key: "house_w", x: bounds.minX - 6.2, z: cz + 0.1, baseRot: 0.12, modelIdx: 2 },
    { key: "house_ne", x: bounds.maxX + 6.2, z: bounds.minZ - 4.4, baseRot: -2.45, modelIdx: 0 },
  ];
  const walls: readonly PlacementAnchor[] = [
    { key: "arch_e", x: bounds.maxX + 3.6, z: cz - 1.5, baseRot: -Math.PI / 2 + 0.16, modelIdx: 1 },
    { key: "wall_ne", x: bounds.maxX + 1.2, z: bounds.minZ - 4.2, baseRot: 0.22, modelIdx: 0 },
    { key: "wall_se", x: bounds.maxX + 5.0, z: bounds.maxZ + 2.8, baseRot: -0.42, modelIdx: 0 },
    {
      key: "wall_n",
      x: cx - Math.max(2.0, halfW * 0.35),
      z: bounds.minZ - 3.2,
      baseRot: 0.08,
      modelIdx: 0,
    },
    {
      key: "pillar_n",
      x: cx + Math.max(1.4, halfW * 0.45),
      z: bounds.minZ - 2.3,
      baseRot: 0.4,
      modelIdx: 2,
    },
    {
      key: "pillar_s",
      x: cx - Math.max(1.4, halfW * 0.35),
      z: bounds.maxZ + 2.5,
      baseRot: -0.6,
      modelIdx: 2,
    },
    {
      key: "rubble_se",
      x: bounds.maxX + 2.5,
      z: Math.max(cz + halfD * 0.55, bounds.maxZ - 0.8),
      baseRot: 1.1,
      modelIdx: 3,
    },
    { key: "rubble_sw", x: bounds.minX - 1.6, z: bounds.maxZ + 3.4, baseRot: 2.2, modelIdx: 3 },
    { key: "rubble_nw", x: bounds.minX - 1.8, z: bounds.minZ - 3.8, baseRot: -1.4, modelIdx: 3 },
  ];
  return { houses, walls };
}

export function buildPropAndLightAnchors(bounds: BoardBounds, maxLights: number) {
  const cx = bounds.center[0];
  const cz = bounds.center[2];
  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const props: readonly PlacementAnchor[] = [
    { key: "tree_nw", x: bounds.minX - 4.8, z: bounds.minZ - 7.0, modelIdx: 0 },
    { key: "tree_ne", x: bounds.maxX + 6.4, z: bounds.minZ - 0.5, modelIdx: 1 },
    { key: "tree_se", x: bounds.maxX + 6.8, z: bounds.maxZ + 5.0, modelIdx: 0 },
    { key: "tree_sw", x: bounds.minX - 6.2, z: bounds.maxZ + 5.8, modelIdx: 1 },
    { key: "tree_n", x: cx + 1.8, z: bounds.minZ - 5.6, modelIdx: 1 },
    { key: "fence_w", x: bounds.minX - 2.8, z: cz - halfD * 0.2, modelIdx: 2 },
    { key: "fence_e", x: bounds.maxX + 6.0, z: cz + halfD * 0.25, modelIdx: 2 },
    {
      key: "fence_s",
      x: cx + Math.max(1.5, halfW * 0.35),
      z: bounds.maxZ + 3.0,
      modelIdx: 2,
    },
  ];
  const lights: readonly PlacementAnchor[] = [
    { key: "torch_sw", x: bounds.minX - 2.15, z: bounds.maxZ + 1.25, modelIdx: 0 },
    { key: "brazier_nw", x: bounds.minX - 2.15, z: bounds.minZ - 1.65, modelIdx: 1 },
    { key: "brazier_ne", x: bounds.maxX + 2.15, z: bounds.minZ - 1.65, modelIdx: 1 },
    { key: "torch_se", x: bounds.maxX + 2.15, z: bounds.maxZ + 1.65, modelIdx: 0 },
  ];
  return { props, lights: lights.slice(0, maxLights) };
}
