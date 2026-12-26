import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeBoardGridMetrics,
  resolveTileSize,
  tileCoordToWorldCenter,
} from "../coordinates";
import type {
  BoardFloorPlan,
  BoardGridMetrics,
  BoardTileData,
  FloorTextureManifest,
  ModularTextureStateEvent,
} from "./contractTypes.ts";
import { ModularFloorLayers } from "./ModularFloorLayers";
import { buildStaticInstancedMesh, composeStaticMatrix } from "./modularInstancing.ts";
import { createThreePbrMaterialPool, type ThreePbrMaterialPool } from "./pbrMaterialPool.ts";

export type { ModularTextureStateEvent };

export interface ModularFloorRendererProps {
  readonly plan: BoardFloorPlan;
  readonly tiles: readonly BoardTileData[];
  readonly manifest?: FloorTextureManifest;
  readonly tileSize?: number;
  readonly tileThickness?: number;
  readonly gridSize?: number;
  readonly receiveShadow?: boolean;
  readonly castShadow?: boolean;
  readonly deferDecals?: boolean;
  readonly onTextureStateChange?: (event: ModularTextureStateEvent) => void;
}

const BODY_TOP_CLEARANCE = 0.002;
const DEFAULT_GRID_SIZE = 3;

class TextureStateListenerHub {
  private listener: ((event: ModularTextureStateEvent) => void) | undefined;

  setListener(fn: ((event: ModularTextureStateEvent) => void) | undefined): void {
    this.listener = fn;
  }

  readonly emit = (event: ModularTextureStateEvent): void => {
    this.listener?.(event);
  };
}

function resolveModularGridSize(
  explicitGridSize: number | undefined,
  tiles: readonly BoardTileData[],
): number {
  if (
    explicitGridSize !== undefined &&
    Number.isInteger(explicitGridSize) &&
    explicitGridSize >= 1
  ) {
    return explicitGridSize;
  }
  const firstTileGrid = tiles.find(
    (tile) =>
      typeof tile.gridSize === "number" && Number.isInteger(tile.gridSize) && tile.gridSize >= 1,
  )?.gridSize;
  return firstTileGrid ?? DEFAULT_GRID_SIZE;
}

function useModularSharedResources() {
  const sharedResources = useMemo(() => {
    const unitPlane = new THREE.PlaneGeometry(1, 1);
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: "#2b2019",
      roughness: 0.9,
      metalness: 0.08,
    });
    return { unitPlane, unitBox, bodyMaterial };
  }, []);

  useEffect(() => {
    return () => {
      sharedResources.unitPlane.dispose();
      sharedResources.unitBox.dispose();
      sharedResources.bodyMaterial.dispose();
    };
  }, [sharedResources]);

  return sharedResources;
}

function useModularMaterialPool(
  manifest: FloorTextureManifest | undefined,
  deferDecals: boolean,
  invalidate: () => void,
  onTextureStateChange: ((event: ModularTextureStateEvent) => void) | undefined,
): ThreePbrMaterialPool {
  const [listenerHub] = useState(() => new TextureStateListenerHub());
  const [initialDeferDetails] = useState(() => deferDecals);

  useEffect(() => {
    listenerHub.setListener(onTextureStateChange);
  }, [listenerHub, onTextureStateChange]);

  const materialPool = useMemo(
    () =>
      createThreePbrMaterialPool({
        manifest,
        deferDetailChannels: initialDeferDetails,
        onInvalidate: invalidate,
        onStateChange: listenerHub.emit,
      }),
    [manifest, initialDeferDetails, invalidate, listenerHub],
  );

  useEffect(() => {
    if (!deferDecals) {
      materialPool.flushDetailChannels?.();
    }
  }, [deferDecals, materialPool]);

  useEffect(() => {
    return () => {
      materialPool.disposeAll();
    };
  }, [materialPool]);

  return materialPool;
}

interface ModularTileBodiesProps {
  readonly tiles: readonly BoardTileData[];
  readonly boardMetrics: BoardGridMetrics;
  readonly tileSize: number;
  readonly tileThickness: number;
  readonly unitBox: THREE.BoxGeometry;
  readonly bodyMaterial: THREE.MeshStandardMaterial;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}

function ModularTileBodies({
  tiles,
  boardMetrics,
  tileSize,
  tileThickness,
  unitBox,
  bodyMaterial,
  castShadow: _castShadow,
  receiveShadow,
}: ModularTileBodiesProps) {
  const instancedMesh = useMemo(() => {
    if (tiles.length === 0) return null;
    const bodyHeight = Math.max(0.01, tileThickness - BODY_TOP_CLEARANCE);
    const bodyCenterY = -(tileThickness + BODY_TOP_CLEARANCE) / 2;
    const matrices = tiles.map((tile) => {
      const worldCenter = tileCoordToWorldCenter(tile.coord, boardMetrics);
      const size = resolveTileSize(tile, tileSize);
      return composeStaticMatrix({
        position: [worldCenter[0], bodyCenterY, worldCenter[2]],
        rotation: [0, 0, 0],
        scale: [size, bodyHeight, size],
      });
    });
    return buildStaticInstancedMesh({
      name: "modular-tile-bodies-instanced",
      geometry: unitBox,
      material: bodyMaterial,
      matrices,
      castShadow: false,
      receiveShadow,
    });
  }, [tiles, boardMetrics, tileSize, tileThickness, unitBox, bodyMaterial, receiveShadow]);

  useEffect(
    () => () => {
      instancedMesh?.dispose();
    },
    [instancedMesh],
  );

  if (!instancedMesh) return null;

  return (
    <group name="modular-floor-tile-bodies">
      <primitive object={instancedMesh} />
    </group>
  );
}

/**
 * Orquestrador 3D do piso modular PBR em 3 camadas:
 * - Corpo físico escuro das peças em `Y ∈ [-tileThickness, -0.002]` (contrato `BoardTile`).
 * - Camada 1: `ModularZoneMesh` em `Y = 0` (texturas PBR + simetria D4 + seamless-blend).
 * - Camada 2: `FloorDecalLayer` em `Y = 0.004` (decalques alpha sem Z-fighting).
 * - Camada 3: `EdgeTransitionLayer` em `Y ∈ [0, 0.016]` (soleiras, degraus, pilastras e frisos).
 * Compatível com `frameloop="demand"` e descarte completo (`disposeAll`) ao desmontar.
 */
export function ModularFloorRenderer(props: ModularFloorRendererProps) {
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const tileThickness = props.tileThickness ?? DEFAULT_TILE_THICKNESS;
  const receiveShadow = props.receiveShadow ?? true;
  const castShadow = props.castShadow ?? true;
  const invalidate = useThree((state) => state.invalidate);
  const resolvedGridSize = useMemo(
    () => resolveModularGridSize(props.gridSize, props.tiles),
    [props.gridSize, props.tiles],
  );
  const boardMetrics = useMemo(
    () => computeBoardGridMetrics(props.tiles, tileSize, tileThickness),
    [props.tiles, tileSize, tileThickness],
  );
  const sharedResources = useModularSharedResources();
  const materialPool = useModularMaterialPool(
    props.manifest,
    props.deferDecals === true,
    invalidate,
    props.onTextureStateChange,
  );

  useEffect(() => {
    invalidate();
  });

  return (
    <group name="modular-floor-renderer-root">
      <ModularTileBodies
        tiles={props.tiles}
        boardMetrics={boardMetrics}
        tileSize={tileSize}
        tileThickness={tileThickness}
        unitBox={sharedResources.unitBox}
        bodyMaterial={sharedResources.bodyMaterial}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />
      <ModularFloorLayers
        plan={props.plan}
        boardMetrics={boardMetrics}
        gridSize={resolvedGridSize}
        materialPool={materialPool}
        sharedUnitPlane={sharedResources.unitPlane}
        sharedUnitBox={sharedResources.unitBox}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
        deferDecals={props.deferDecals}
      />
    </group>
  );
}
