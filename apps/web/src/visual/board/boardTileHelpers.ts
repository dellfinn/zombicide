import type { ThreeEvent } from "@react-three/fiber";
import type * as THREE from "three";
import type { PlaceholderTextureStore } from "./placeholderTextures";
import type {
  BoardTileData,
  BoardTileInteractionEvent,
  TextureCacheEntry,
  TileTextureLoadingState,
} from "./types";

export function createFallbackEntry(textureRef: string | null): TextureCacheEntry<THREE.Texture> {
  const hasRef = textureRef !== null && textureRef.trim() !== "";
  return {
    ref: textureRef ?? "",
    state: hasRef ? "idle" : "missing",
    asset: null,
    error: null,
    refCount: 0,
  };
}

export function resolveSurfaceColor(
  loadedTexture: THREE.Texture | null,
  effectiveState: TileTextureLoadingState,
): string {
  if (loadedTexture) return "#ffffff";
  if (effectiveState === "error") return "#6b2824";
  if (effectiveState === "missing") return "#3b2e22";
  return "#2c2824";
}

export function resolveFallbackTexture(
  effectiveState: TileTextureLoadingState,
  isPartial: boolean,
  placeholderStore: PlaceholderTextureStore,
  faceLabel: string,
): THREE.Texture | null {
  if (effectiveState === "loaded") {
    return isPartial ? placeholderStore.getTexture("partial-gap", faceLabel) : null;
  }
  const kind =
    effectiveState === "error" ? "error" : effectiveState === "missing" ? "missing" : "loading";
  return placeholderStore.getTexture(kind, faceLabel);
}

function buildInteractionEvent(
  tile: BoardTileData,
  point: THREE.Vector3,
): BoardTileInteractionEvent {
  return {
    tileId: tile.id,
    face: tile.face,
    coord: tile.coord,
    orientation: tile.orientation,
    worldPoint: [point.x, point.y, point.z],
  };
}

export function createTileHandlers(
  tile: BoardTileData,
  onTileClick?: (event: BoardTileInteractionEvent) => void,
  onTileHover?: (event: BoardTileInteractionEvent | null) => void,
) {
  return {
    onClick: onTileClick
      ? (event: ThreeEvent<MouseEvent>) => {
          if (event.delta >= 5) return;
          event.stopPropagation();
          onTileClick(buildInteractionEvent(tile, event.point));
        }
      : undefined,
    onPointerOver: onTileHover
      ? (event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          onTileHover(buildInteractionEvent(tile, event.point));
        }
      : undefined,
    onPointerOut: onTileHover
      ? (event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          onTileHover(null);
        }
      : undefined,
  };
}
