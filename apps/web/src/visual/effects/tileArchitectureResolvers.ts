import {
  DEFAULT_TILE_SIZE,
  getArchitecturalScale,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
} from "../board/coordinates.ts";
import type { BoardGridMetrics, BoardTileData } from "../board/types.ts";
import {
  DOOR_OPENING_HALF_UV,
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_MODEL_NATIVE_LENGTH,
  type DoorAnchorUV,
  type PropPlacementUV,
  type WallSegmentUV,
} from "./tileArchitectureData.ts";
import { cleanZero } from "./tileArchitectureGeometry.ts";
import type { EdgeMidpointResult, WorldVec3 } from "./types.ts";

export interface ResolvedWallLocal {
  readonly localPosition: WorldVec3;
  readonly localRotationY: number;
  readonly length: number;
  readonly scale: WorldVec3;
}

export interface ResolvedPropLocal {
  readonly asset: PropPlacementUV["asset"];
  readonly localPosition: WorldVec3;
  readonly rotationY: number;
  readonly scale: number;
}

export function resolveWallSegmentLocal(
  wall: WallSegmentUV,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedWallLocal {
  const x0 = (wall.u0 - 0.5) * tileSize;
  const z0 = (wall.v0 - 0.5) * tileSize;
  const x1 = (wall.u1 - 0.5) * tileSize;
  const z1 = (wall.v1 - 0.5) * tileSize;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const length = Math.hypot(dx, dz);
  const archScale = getArchitecturalScale(tileSize);
  return {
    localPosition: [cleanZero((x0 + x1) / 2), 0, cleanZero((z0 + z1) / 2)],
    localRotationY: cleanZero(-Math.atan2(dz, dx)),
    length,
    scale: [
      length / WALL_MODEL_NATIVE_LENGTH,
      WALL_BASE_HEIGHT_SCALE * archScale,
      WALL_BASE_THICKNESS_SCALE * archScale,
    ],
  };
}

export function resolvePropPlacementLocal(
  prop: PropPlacementUV,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedPropLocal {
  const archScale = getArchitecturalScale(tileSize);
  return {
    asset: prop.asset,
    localPosition: [cleanZero((prop.u - 0.5) * tileSize), 0, cleanZero((prop.v - 0.5) * tileSize)],
    rotationY: prop.rotationY,
    scale: prop.baseScale * archScale,
  };
}

export function parseTileDoorId(
  doorId: string,
): { readonly tileId: string; readonly localId: string } | null {
  const parts = doorId.split(":");
  if (parts.length === 3 && parts[1] === "door" && parts[0] !== "" && parts[2] !== "") {
    return { tileId: parts[0], localId: parts[2] };
  }
  if (parts.length === 2 && parts[0] !== "" && parts[1] !== "") {
    return { tileId: parts[0], localId: parts[1] };
  }
  return null;
}

export function resolveDoorAnchorWorld(
  tile: Pick<BoardTileData, "coord" | "orientation"> & {
    readonly size?: number;
    readonly dimension?: number;
  },
  anchor: DoorAnchorUV,
  grid: BoardGridMetrics,
  tileSize: number = DEFAULT_TILE_SIZE,
): EdgeMidpointResult {
  const effectiveSize = tile.size ?? tile.dimension ?? tileSize;
  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tile.coord, grid);
  const [rotX, rotZ] = rotateLocalOffsetXZ(
    (anchor.u - 0.5) * effectiveSize,
    (anchor.v - 0.5) * effectiveSize,
    tile.orientation,
  );
  const isRotatedOdd = tile.orientation === 90 || tile.orientation === 270;
  const worldAxis: "horizontal" | "vertical" =
    anchor.orientation === "horizontal"
      ? isRotatedOdd
        ? "horizontal"
        : "vertical"
      : isRotatedOdd
        ? "vertical"
        : "horizontal";
  return {
    position: [cleanZero(tileCenterX + rotX), 0, cleanZero(tileCenterZ + rotZ)],
    rotationY: worldAxis === "vertical" ? 0 : Math.PI / 2,
    axis: worldAxis,
    normal: worldAxis === "vertical" ? [0, 0, 1] : [1, 0, 0],
    span: DOOR_OPENING_HALF_UV * 2 * effectiveSize,
  };
}
