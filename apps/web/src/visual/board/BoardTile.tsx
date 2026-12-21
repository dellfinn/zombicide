import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  createFallbackEntry,
  createTileHandlers,
  resolveFallbackTexture,
  resolveSurfaceColor,
} from "./boardTileHelpers";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeTextureSurfaceLayout,
  quarterTurnToRadians,
  resolveTileSize,
} from "./coordinates";
import type { PlaceholderTextureStore } from "./placeholderTextures";
import type { BoardTextureCache } from "./textureCache";
import type {
  BoardTileData,
  BoardTileInteractionEvent,
  BoardTileLoadingChangeEvent,
  TextureCacheEntry,
  TileTextureLoadingState,
  WorldVec3,
} from "./types";

export interface BoardTileProps {
  readonly tile: BoardTileData;
  readonly worldCenter: WorldVec3;
  readonly tileSize?: number;
  readonly tileThickness?: number;
  readonly textureCache: BoardTextureCache<THREE.Texture>;
  readonly placeholderStore: PlaceholderTextureStore;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly sharedUnitBox: THREE.BoxGeometry;
  readonly sharedBodyMaterial: THREE.MeshStandardMaterial;
  readonly receiveShadow?: boolean;
  readonly castShadow?: boolean;
  readonly onTileClick?: (event: BoardTileInteractionEvent) => void;
  readonly onTileHover?: (event: BoardTileInteractionEvent | null) => void;
  readonly onLoadingStateChange?: (event: BoardTileLoadingChangeEvent) => void;
}

const BODY_TOP_CLEARANCE = 0.002;
const GAP_LAYER_Y = -0.001;

function useBoardTileTextureState(
  tile: BoardTileData,
  textureCache: BoardTextureCache<THREE.Texture>,
  invalidate: () => void,
  onLoadingStateChange?: (event: BoardTileLoadingChangeEvent) => void,
) {
  const normalizedRef = tile.textureRef !== null ? tile.textureRef.trim() : "";
  const [liveEntry, setLiveEntry] = useState<TextureCacheEntry<THREE.Texture> | null>(null);

  useEffect(() => {
    textureCache.acquire(tile.textureRef);
    invalidate();
    const unsubscribe = textureCache.subscribe((updated) => {
      if (normalizedRef !== "" && updated.ref === normalizedRef) {
        setLiveEntry(updated);
        invalidate();
      }
    });
    return () => {
      unsubscribe();
      textureCache.release(tile.textureRef);
    };
  }, [textureCache, tile.textureRef, normalizedRef, invalidate]);

  const entry =
    liveEntry !== null && liveEntry.ref === normalizedRef
      ? liveEntry
      : (textureCache.get(tile.textureRef) ?? createFallbackEntry(tile.textureRef));
  const effectiveState: TileTextureLoadingState = normalizedRef === "" ? "missing" : entry.state;

  useEffect(() => {
    const hasError = entry.error !== null && entry.error !== "";
    onLoadingStateChange?.({
      tileId: tile.id,
      face: tile.face,
      textureRef: tile.textureRef,
      state: effectiveState,
      ...(hasError ? { error: entry.error } : {}),
    });
  }, [onLoadingStateChange, tile.id, tile.face, tile.textureRef, effectiveState, entry.error]);

  return { entry, effectiveState };
}

function useSurfaceMaterialLifecycle(
  loadedTexture: THREE.Texture | null,
  fallbackTexture: THREE.Texture | null,
  effectiveState: TileTextureLoadingState,
  isPartial: boolean,
) {
  const surfaceMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: loadedTexture ?? fallbackTexture,
        color: resolveSurfaceColor(loadedTexture, effectiveState),
        roughness: 0.88,
        metalness: 0.04,
      }),
    [loadedTexture, fallbackTexture, effectiveState],
  );
  const gapMaterial = useMemo(
    () =>
      !loadedTexture || !isPartial
        ? null
        : new THREE.MeshStandardMaterial({
            map: fallbackTexture,
            color: fallbackTexture ? "#ffffff" : "#211c18",
            roughness: 0.94,
            metalness: 0.02,
          }),
    [loadedTexture, isPartial, fallbackTexture],
  );
  useEffect(() => {
    return () => {
      surfaceMaterial.dispose();
    };
  }, [surfaceMaterial]);
  useEffect(() => {
    return () => {
      gapMaterial?.dispose();
    };
  }, [gapMaterial]);
  return { surfaceMaterial, gapMaterial };
}

function useBoardTileMaterials(params: {
  readonly entry: TextureCacheEntry<THREE.Texture>;
  readonly effectiveState: TileTextureLoadingState;
  readonly resolvedSize: number;
  readonly placeholderStore: PlaceholderTextureStore;
  readonly faceLabel: string;
}) {
  const { entry, effectiveState, resolvedSize, placeholderStore, faceLabel } = params;
  const surfaceLayout = useMemo(
    () =>
      effectiveState === "loaded" && entry.asset
        ? computeTextureSurfaceLayout(
            entry.asset.naturalWidth,
            entry.asset.naturalHeight,
            resolvedSize,
          )
        : computeTextureSurfaceLayout(1, 1, resolvedSize),
    [effectiveState, entry.asset, resolvedSize],
  );
  const loadedTexture = effectiveState === "loaded" ? (entry.asset?.texture ?? null) : null;
  const fallbackTexture = useMemo(
    () =>
      resolveFallbackTexture(effectiveState, surfaceLayout.isPartial, placeholderStore, faceLabel),
    [effectiveState, surfaceLayout.isPartial, placeholderStore, faceLabel],
  );
  const { surfaceMaterial, gapMaterial } = useSurfaceMaterialLifecycle(
    loadedTexture,
    fallbackTexture,
    effectiveState,
    surfaceLayout.isPartial,
  );
  return { surfaceLayout, surfaceMaterial, gapMaterial };
}

interface BoardTileMeshesProps {
  readonly tile: BoardTileData;
  readonly worldCenter: WorldVec3;
  readonly resolvedSize: number;
  readonly tileThickness: number;
  readonly sharedUnitBox: THREE.BoxGeometry;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly sharedBodyMaterial: THREE.MeshStandardMaterial;
  readonly surfaceMaterial: THREE.MeshStandardMaterial;
  readonly gapMaterial: THREE.MeshStandardMaterial | null;
  readonly surfaceLayout: ReturnType<typeof computeTextureSurfaceLayout>;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly handlers: ReturnType<typeof createTileHandlers>;
}

function BoardTileMeshes(props: BoardTileMeshesProps) {
  const bodyHeight = Math.max(0.01, props.tileThickness - BODY_TOP_CLEARANCE);
  const bodyCenterY = -(props.tileThickness + BODY_TOP_CLEARANCE) / 2;
  return (
    <group
      name={`board-tile-${props.tile.id}`}
      position={[props.worldCenter[0], 0, props.worldCenter[2]]}
      rotation={[0, quarterTurnToRadians(props.tile.orientation), 0]}
    >
      <mesh
        geometry={props.sharedUnitBox}
        material={props.sharedBodyMaterial}
        position={[0, bodyCenterY, 0]}
        scale={[props.resolvedSize, bodyHeight, props.resolvedSize]}
        castShadow={props.castShadow}
        receiveShadow={props.receiveShadow}
      />
      {props.gapMaterial ? (
        <mesh
          geometry={props.sharedUnitPlane}
          material={props.gapMaterial}
          position={[0, GAP_LAYER_Y, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[props.resolvedSize, props.resolvedSize, 1]}
          receiveShadow={props.receiveShadow}
        />
      ) : null}
      <mesh
        geometry={props.sharedUnitPlane}
        material={props.surfaceMaterial}
        position={[props.surfaceLayout.offsetX, 0, props.surfaceLayout.offsetZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[props.surfaceLayout.width, props.surfaceLayout.depth, 1]}
        receiveShadow={props.receiveShadow}
        onClick={props.handlers.onClick}
        onPointerOver={props.handlers.onPointerOver}
        onPointerOut={props.handlers.onPointerOut}
      />
    </group>
  );
}

export function BoardTile(props: BoardTileProps) {
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const tileThickness = props.tileThickness ?? DEFAULT_TILE_THICKNESS;
  const invalidate = useThree((state) => state.invalidate);
  const resolvedSize = resolveTileSize(props.tile, tileSize);
  const { entry, effectiveState } = useBoardTileTextureState(
    props.tile,
    props.textureCache,
    invalidate,
    props.onLoadingStateChange,
  );
  const { surfaceLayout, surfaceMaterial, gapMaterial } = useBoardTileMaterials({
    entry,
    effectiveState,
    resolvedSize,
    placeholderStore: props.placeholderStore,
    faceLabel: props.tile.label ?? props.tile.face,
  });
  useEffect(() => {
    invalidate();
  });

  const handlers = createTileHandlers(props.tile, props.onTileClick, props.onTileHover);
  return (
    <BoardTileMeshes
      tile={props.tile}
      worldCenter={props.worldCenter}
      resolvedSize={resolvedSize}
      tileThickness={tileThickness}
      sharedUnitBox={props.sharedUnitBox}
      sharedUnitPlane={props.sharedUnitPlane}
      sharedBodyMaterial={props.sharedBodyMaterial}
      surfaceMaterial={surfaceMaterial}
      gapMaterial={gapMaterial}
      surfaceLayout={surfaceLayout}
      castShadow={props.castShadow ?? true}
      receiveShadow={props.receiveShadow ?? true}
      handlers={handlers}
    />
  );
}
