export type TileLocalZoneId = "nw" | "n" | "ne" | "w" | "c" | "e" | "sw" | "s" | "se";
/** Alias de compatibilidade para importações legadas. */
export type TileQuadrant = TileLocalZoneId;
export type DoorWallOrientation = "horizontal" | "vertical";

export const TILE_LOCAL_ZONE_IDS: readonly TileLocalZoneId[] = [
  "nw",
  "n",
  "ne",
  "w",
  "c",
  "e",
  "sw",
  "s",
  "se",
];

export interface ZoneRectUV {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export interface TileSplitSpec {
  readonly u1: number;
  readonly u2: number;
  readonly v1: number;
  readonly v2: number;
}

export interface WallSegmentUV {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export interface DoorAnchorUV {
  readonly u: number;
  readonly v: number;
  readonly orientation: DoorWallOrientation;
}

export interface PropPlacementUV {
  readonly asset: "barril" | "caixa" | "escombros";
  readonly u: number;
  readonly v: number;
  readonly rotationY: number;
  readonly baseScale: number;
}

export interface TileArchitectureSpec {
  readonly face: string;
  readonly split: TileSplitSpec;
  readonly zoneRegions: Readonly<Record<TileLocalZoneId, ZoneRectUV>>;
  readonly buildingZones: readonly TileLocalZoneId[];
  readonly walls: readonly WallSegmentUV[];
  readonly doors: Readonly<Record<string, DoorAnchorUV>>;
  readonly props: readonly PropPlacementUV[];
}

export const WALL_MODEL_NATIVE_LENGTH = 2.496;
export const WALL_BASE_HEIGHT_SCALE = 0.39;
export const WALL_BASE_THICKNESS_SCALE = 0.46;
export const WALL_HALF_THICKNESS_WORLD = 0.105;
export const WALL_EDGE_INSET_UV = 0.03;

export const DEFAULT_SPLIT_3X3: TileSplitSpec = { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 };

export const TILE_SPLIT_BY_FACE: Readonly<Record<string, TileSplitSpec>> = {
  "1R": { u1: 0.345, u2: 0.65, v1: 0.34, v2: 0.645 },
  "1V": { u1: 0.35, u2: 0.665, v1: 0.34, v2: 0.66 },
  "2R": { u1: 0.345, u2: 0.645, v1: 0.34, v2: 0.65 },
  "2V": { u1: 0.345, u2: 0.655, v1: 0.345, v2: 0.65 },
  "3R": { u1: 0.345, u2: 0.655, v1: 0.345, v2: 0.65 },
  "3V": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "4R": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "4V": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "5R": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "5V": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "6R": { u1: 0.34, u2: 0.66, v1: 0.34, v2: 0.66 },
  "6V": { u1: 0.35, u2: 0.65, v1: 0.345, v2: 0.65 },
  "7R": { u1: 0.35, u2: 0.65, v1: 0.345, v2: 0.65 },
  "7V": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "8R": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "8V": { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  "9R": { u1: 0.35, u2: 0.645, v1: 0.345, v2: 0.645 },
  "9V": { u1: 0.35, u2: 0.65, v1: 0.345, v2: 0.65 },
};

export const DEFAULT_PROPS_BY_FACE: Readonly<Record<string, readonly PropPlacementUV[]>> = {
  "1V": [
    { asset: "barril", u: 0.14, v: 0.14, rotationY: 0.4, baseScale: 0.45 },
    { asset: "caixa", u: 0.16, v: 0.86, rotationY: 0.12, baseScale: 0.42 },
  ],
  "2R": [{ asset: "escombros", u: 0.84, v: 0.84, rotationY: 0.35, baseScale: 0.48 }],
  "8V": [{ asset: "barril", u: 0.84, v: 0.48, rotationY: 1.1, baseScale: 0.44 }],
  "9V": [{ asset: "caixa", u: 0.16, v: 0.84, rotationY: 0.6, baseScale: 0.42 }],
};

export const DOOR_ANCHOR_OVERRIDES: Readonly<
  Record<string, Readonly<Record<string, DoorAnchorUV>>>
> = {
  "1V": {
    d1: { u: 0.35, v: 0.24, orientation: "vertical" },
    d2: { u: 0.35, v: 0.64, orientation: "vertical" },
  },
  "4V": {
    d1: { u: 0.345, v: 0.14, orientation: "vertical" },
    d4: { u: 0.65, v: 0.88, orientation: "vertical" },
  },
  "5R": { d3: { u: 0.65, v: 0.845, orientation: "vertical" } },
  "6V": { d1: { u: 0.48, v: 0.345, orientation: "horizontal" } },
  "7R": {
    d1: { u: 0.35, v: 0.565, orientation: "vertical" },
    d2: { u: 0.65, v: 0.85, orientation: "vertical" },
  },
  "8R": { d3: { u: 0.65, v: 0.845, orientation: "vertical" } },
};

export {
  DOOR_OPENING_HALF_UV,
  FAITHFUL_WALLS_BY_FACE,
  poly,
  splitGap,
} from "./tileArchitectureWalls.ts";
