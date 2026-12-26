import { useEffect, useMemo, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { BoardLighting } from "./BoardLighting";
import { BoardTile } from "./BoardTile";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeBoardGridMetrics,
  metricsToBoardBounds,
  tileCoordToWorldCenter,
  useBoardRendererResources,
  type BoardSharedResources,
} from "./boardRendererResources";
import type { BoardFloorPlan, FloorRenderMode, FloorTextureManifest } from "./floor/types";
import {
  ModularFloorRenderer,
  type ModularTextureStateEvent,
} from "./modular/ModularFloorRenderer";
import type { BoardTextureCache } from "./textureCache";
import type {
  BoardBounds,
  BoardLightingConfig,
  BoardTileData,
  BoardTileInteractionEvent,
  BoardTileLoadingChangeEvent,
  WorldVec3,
} from "./types";

export interface BoardRendererProps {
  readonly tiles: readonly BoardTileData[];
  readonly tileSize?: number;
  readonly tileThickness?: number;
  readonly renderMode?: FloorRenderMode;
  readonly floorPlan?: BoardFloorPlan;
  readonly floorManifest?: FloorTextureManifest;
  readonly textureCache?: BoardTextureCache<THREE.Texture>;
  readonly lighting?: BoardLightingConfig | false;
  readonly showTableFrame?: boolean;
  readonly receiveShadow?: boolean;
  readonly castShadow?: boolean;
  readonly deferDecals?: boolean;
  readonly onBoundsChange?: (bounds: BoardBounds) => void;
  readonly onTileClick?: (event: BoardTileInteractionEvent) => void;
  readonly onTileHover?: (event: BoardTileInteractionEvent | null) => void;
  readonly onTileLoadingStateChange?: (event: BoardTileLoadingChangeEvent) => void;
  readonly onModularTextureStateChange?: (event: ModularTextureStateEvent) => void;
  readonly children?: ReactNode;
}

const FRAME_MARGIN = 0.07;
const FRAME_THICKNESS = 0.22;

function BoardTableFrame(props: {
  readonly bounds: BoardBounds;
  readonly tileThickness: number;
  readonly receiveShadow: boolean;
  readonly sharedResources: BoardSharedResources;
}) {
  const frameWidth = props.bounds.width + FRAME_MARGIN * 2;
  const frameDepth = props.bounds.depth + FRAME_MARGIN * 2;
  return (
    <group name="board-table-frame">
      <mesh
        geometry={props.sharedResources.unitBox}
        material={props.sharedResources.frameMaterial}
        position={[0, -props.tileThickness - FRAME_THICKNESS / 2, 0]}
        scale={[frameWidth, FRAME_THICKNESS, frameDepth]}
        receiveShadow={props.receiveShadow}
      />
      <mesh
        geometry={props.sharedResources.unitBox}
        material={props.sharedResources.trimMaterial}
        position={[0, -props.tileThickness * 0.55, 0]}
        scale={[frameWidth + 0.02, 0.03, frameDepth + 0.02]}
        receiveShadow={props.receiveShadow}
      />
    </group>
  );
}

function BoardTileGroup(props: {
  readonly positionedTiles: readonly {
    readonly tile: BoardTileData;
    readonly worldCenter: WorldVec3;
  }[];
  readonly tileSize: number;
  readonly tileThickness: number;
  readonly textureCache: BoardTextureCache<THREE.Texture>;
  readonly placeholderStore: ReturnType<typeof useBoardRendererResources>["placeholderStore"];
  readonly sharedResources: BoardSharedResources;
  readonly receiveShadow: boolean;
  readonly castShadow: boolean;
  readonly onTileClick?: (event: BoardTileInteractionEvent) => void;
  readonly onTileHover?: (event: BoardTileInteractionEvent | null) => void;
  readonly onTileLoadingStateChange?: (event: BoardTileLoadingChangeEvent) => void;
}) {
  return (
    <group name="board-tiles">
      {props.positionedTiles.map(({ tile, worldCenter }) => (
        <BoardTile
          key={tile.id}
          tile={tile}
          worldCenter={worldCenter}
          tileSize={props.tileSize}
          tileThickness={props.tileThickness}
          textureCache={props.textureCache}
          placeholderStore={props.placeholderStore}
          sharedUnitPlane={props.sharedResources.unitPlane}
          sharedUnitBox={props.sharedResources.unitBox}
          sharedBodyMaterial={props.sharedResources.bodyMaterial}
          receiveShadow={props.receiveShadow}
          castShadow={props.castShadow}
          onTileClick={props.onTileClick}
          onTileHover={props.onTileHover}
          onLoadingStateChange={props.onTileLoadingStateChange}
        />
      ))}
    </group>
  );
}

function useBoardRendererLayout(props: BoardRendererProps) {
  const { onBoundsChange, tiles } = props;
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const tileThickness = props.tileThickness ?? DEFAULT_TILE_THICKNESS;
  const invalidate = useThree((state) => state.invalidate);
  const useModularFloor =
    (props.renderMode ?? (props.floorPlan ? "modular-pbr" : "reference-scan")) === "modular-pbr" &&
    props.floorPlan !== undefined;
  const { textureCache, placeholderStore, sharedResources } = useBoardRendererResources(
    props.textureCache,
  );
  const metrics = useMemo(
    () => computeBoardGridMetrics(tiles, tileSize, tileThickness),
    [tiles, tileSize, tileThickness],
  );
  const bounds = useMemo<BoardBounds>(() => metricsToBoardBounds(metrics), [metrics]);
  const positionedTiles = useMemo(
    () => tiles.map((tile) => ({ tile, worldCenter: tileCoordToWorldCenter(tile.coord, metrics) })),
    [tiles, metrics],
  );

  useEffect(() => {
    onBoundsChange?.(bounds);
    invalidate();
  }, [bounds, onBoundsChange, invalidate]);
  useEffect(() => {
    textureCache.syncActiveRefs(useModularFloor ? [] : tiles.map((tile) => tile.textureRef));
    invalidate();
  }, [tiles, textureCache, useModularFloor, invalidate]);

  return {
    tileSize,
    tileThickness,
    useModularFloor,
    textureCache,
    placeholderStore,
    sharedResources,
    bounds,
    positionedTiles,
  };
}

export function BoardRenderer(props: BoardRendererProps) {
  const receiveShadow = props.receiveShadow ?? true;
  const castShadow = props.castShadow ?? true;
  const s = useBoardRendererLayout(props);

  return (
    <group name="board-renderer-root">
      {props.lighting !== false ? (
        <BoardLighting bounds={s.bounds} config={props.lighting} />
      ) : null}
      {props.showTableFrame === true && props.tiles.length > 0 ? (
        <BoardTableFrame
          bounds={s.bounds}
          tileThickness={s.tileThickness}
          receiveShadow={receiveShadow}
          sharedResources={s.sharedResources}
        />
      ) : null}
      {s.useModularFloor && props.floorPlan ? (
        <ModularFloorRenderer
          plan={props.floorPlan}
          tiles={props.tiles}
          manifest={props.floorManifest}
          tileSize={s.tileSize}
          tileThickness={s.tileThickness}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
          deferDecals={props.deferDecals}
          onTextureStateChange={props.onModularTextureStateChange}
        />
      ) : (
        <BoardTileGroup
          positionedTiles={s.positionedTiles}
          tileSize={s.tileSize}
          tileThickness={s.tileThickness}
          textureCache={s.textureCache}
          placeholderStore={s.placeholderStore}
          sharedResources={s.sharedResources}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
          onTileClick={props.onTileClick}
          onTileHover={props.onTileHover}
          onTileLoadingStateChange={props.onTileLoadingStateChange}
        />
      )}
      {props.children !== undefined && props.children !== null ? (
        <group name="board-children">{props.children}</group>
      ) : null}
    </group>
  );
}
