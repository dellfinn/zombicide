import type { BoardBounds } from "../board";

export interface PlacementAnchor {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly baseRot?: number;
  readonly modelIdx: number;
}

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
    { key: "house_nw", x: bounds.minX - 4.1, z: bounds.minZ - 2.3, baseRot: 0.42, modelIdx: 0 },
    { key: "house_sw", x: bounds.minX - 4.4, z: bounds.maxZ - 0.6, baseRot: -0.35, modelIdx: 1 },
    { key: "house_w", x: bounds.minX - 5.2, z: cz + 0.4, baseRot: 0.12, modelIdx: 2 },
    { key: "house_ne", x: bounds.maxX + 4.8, z: bounds.minZ - 3.6, baseRot: -2.45, modelIdx: 0 },
  ];
  const walls: readonly PlacementAnchor[] = [
    { key: "arch_e", x: bounds.maxX + 3.1, z: cz - 1.1, baseRot: -Math.PI / 2 + 0.18, modelIdx: 1 },
    { key: "wall_ne", x: bounds.maxX + 2.6, z: bounds.minZ - 2.4, baseRot: 0.25, modelIdx: 0 },
    { key: "wall_se", x: bounds.maxX + 3.4, z: bounds.maxZ + 1.8, baseRot: -0.42, modelIdx: 0 },
    { key: "wall_n", x: cx - 1.2, z: bounds.minZ - 3.0, baseRot: 0.08, modelIdx: 0 },
    { key: "pillar_n", x: cx + halfW * 0.45, z: bounds.minZ - 2.2, baseRot: 0.4, modelIdx: 2 },
    { key: "pillar_s", x: cx - halfW * 0.35, z: bounds.maxZ + 2.5, baseRot: -0.6, modelIdx: 2 },
    { key: "rubble_se", x: bounds.maxX + 2.1, z: cz + halfD * 0.45, baseRot: 1.1, modelIdx: 3 },
    { key: "rubble_sw", x: bounds.minX - 2.2, z: bounds.maxZ + 2.1, baseRot: 2.2, modelIdx: 3 },
    { key: "rubble_nw", x: bounds.minX - 2.4, z: bounds.minZ - 1.9, baseRot: -1.4, modelIdx: 3 },
  ];
  return { houses, walls };
}

export function buildPropAndLightAnchors(bounds: BoardBounds, maxLights: number) {
  const cx = bounds.center[0];
  const cz = bounds.center[2];
  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const props: readonly PlacementAnchor[] = [
    { key: "tree_nw", x: bounds.minX - 3.3, z: bounds.minZ - 4.4, modelIdx: 0 },
    { key: "tree_ne", x: bounds.maxX + 4.4, z: bounds.minZ - 1.4, modelIdx: 1 },
    { key: "tree_se", x: bounds.maxX + 4.6, z: bounds.maxZ + 3.2, modelIdx: 0 },
    { key: "tree_sw", x: bounds.minX - 5.4, z: bounds.maxZ + 2.9, modelIdx: 1 },
    { key: "tree_n", x: cx + 1.8, z: bounds.minZ - 4.6, modelIdx: 1 },
    { key: "fence_w", x: bounds.minX - 2.6, z: cz - halfD * 0.2, modelIdx: 2 },
    { key: "fence_e", x: bounds.maxX + 2.5, z: cz + halfD * 0.15, modelIdx: 2 },
    { key: "fence_s", x: cx + halfW * 0.3, z: bounds.maxZ + 2.9, modelIdx: 2 },
  ];
  const lights: readonly PlacementAnchor[] = [
    { key: "torch_sw", x: bounds.minX - 2.35, z: bounds.maxZ - 0.85, modelIdx: 0 },
    { key: "brazier_nw", x: bounds.minX - 2.15, z: bounds.minZ - 1.55, modelIdx: 1 },
    { key: "brazier_ne", x: bounds.maxX + 2.05, z: bounds.minZ - 1.65, modelIdx: 1 },
    { key: "torch_se", x: bounds.maxX + 2.25, z: bounds.maxZ + 1.45, modelIdx: 0 },
  ];
  return { props, lights: lights.slice(0, maxLights) };
}
