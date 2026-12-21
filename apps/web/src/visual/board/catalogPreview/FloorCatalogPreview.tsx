import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { BoardRenderer } from "../BoardRenderer";
import {
  resolveBoardFloorPlan,
  validateFloorPlan,
  type BoardFloorPlan,
  type FloorTextureManifest,
} from "../floor";
import type { ModularTextureStateEvent } from "../modular";
import type { BoardBounds, BoardTileData, BoardTileLoadingChangeEvent } from "../types";
import {
  CatalogCameraRig,
  CatalogHudOverlay,
  parseQueryParams,
  useCatalogTextureTracking,
  useFloorManifestLoader,
  useSettledReadyFlag,
  type CatalogPreviewView,
  type CatalogQueryParams,
  type FloorCatalogMetrics,
} from "./catalogPreviewHelpers";
import { buildFloorCatalogStressBoard } from "./floorCatalogStressBoard";

export { buildFloorCatalogStressBoard, type CatalogPreviewView, type FloorCatalogMetrics };

declare global {
  interface Window {
    __FLOOR_CATALOG_METRICS__?: FloorCatalogMetrics;
  }
}

function CatalogPreviewCanvas(props: {
  readonly query: CatalogQueryParams;
  readonly manifest: FloorTextureManifest;
  readonly floorPlan: BoardFloorPlan;
  readonly tiles: readonly BoardTileData[];
  readonly bounds: BoardBounds | null;
  readonly onBoundsChange: (bounds: BoardBounds) => void;
  readonly onScanState: (event: BoardTileLoadingChangeEvent) => void;
  readonly onModularState: (event: ModularTextureStateEvent) => void;
}) {
  const { query, manifest, floorPlan, tiles, bounds, onBoundsChange, onScanState, onModularState } =
    props;
  return (
    <Canvas
      key={`${query.view}:${query.mode}:${query.lighting}`}
      frameloop="demand"
      shadows
      orthographic={query.view === "ortho"}
      dpr={[1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      camera={
        query.view === "ortho"
          ? { position: [0, 22, 0], near: 0.1, far: 100, zoom: 60 }
          : { position: [9, 11, 10], fov: 38, near: 0.1, far: 150 }
      }
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <color attach="background" args={["#141210"]} />
      <CatalogCameraRig view={query.view} bounds={bounds} />
      <BoardRenderer
        tiles={tiles}
        renderMode={query.mode}
        floorPlan={floorPlan}
        floorManifest={manifest}
        lighting={{ preset: query.lighting, castShadows: true }}
        onBoundsChange={onBoundsChange}
        onTileLoadingStateChange={query.mode === "reference-scan" ? onScanState : undefined}
        onModularTextureStateChange={query.mode === "modular-pbr" ? onModularState : undefined}
      />
    </Canvas>
  );
}

function buildCatalogMetrics(params: {
  readonly ready: boolean;
  readonly query: CatalogQueryParams;
  readonly floorPlan: BoardFloorPlan | null;
  readonly validationValid: boolean;
  readonly mismatchCount: number;
  readonly manifestError: string | null;
  readonly loadedTextures: number;
  readonly failedTextures: number;
}): FloorCatalogMetrics {
  return {
    ready: params.ready,
    renderMode: params.query.mode,
    view: params.query.view,
    lighting: params.query.lighting,
    zoneCount: params.floorPlan?.zones.length ?? 0,
    transitionCount: params.floorPlan?.transitions.length ?? 0,
    doorExclusionCount: params.floorPlan?.doorExclusions.length ?? 0,
    decalCount: params.floorPlan?.decals.length ?? 0,
    validationPassed:
      params.validationValid && params.mismatchCount === 0 && params.manifestError === null,
    loadedTextures: params.loadedTextures,
    failedTextures: params.failedTextures,
  };
}

function useCatalogMetrics(params: {
  readonly query: CatalogQueryParams;
  readonly manifest: FloorTextureManifest | null;
  readonly manifestError: string | null;
  readonly floorPlan: BoardFloorPlan | null;
  readonly assembledBoard: ReturnType<typeof buildFloorCatalogStressBoard>["assembledBoard"];
  readonly textureCounts: ReturnType<typeof useCatalogTextureTracking>["textureCounts"];
}): FloorCatalogMetrics {
  const { query, manifest, manifestError, floorPlan, assembledBoard, textureCounts } = params;
  const validation = useMemo(
    () => (floorPlan && manifest ? validateFloorPlan(floorPlan, assembledBoard, manifest) : null),
    [floorPlan, assembledBoard, manifest],
  );
  const ready = useSettledReadyFlag(Boolean(manifest && floorPlan && textureCounts.settled));
  return useMemo(
    () =>
      buildCatalogMetrics({
        ready,
        query,
        floorPlan,
        validationValid: validation !== null && validation.valid,
        mismatchCount: assembledBoard.mismatches.length,
        manifestError,
        loadedTextures: textureCounts.loaded,
        failedTextures: textureCounts.failed,
      }),
    [
      ready,
      query,
      floorPlan,
      validation,
      assembledBoard.mismatches.length,
      manifestError,
      textureCounts,
    ],
  );
}

function useCatalogPreviewState() {
  const query = useMemo(() => parseQueryParams(), []);
  const { assembledBoard, tiles } = useMemo(() => buildFloorCatalogStressBoard(), []);
  const { manifest, manifestError } = useFloorManifestLoader();
  const [bounds, setBounds] = useState<BoardBounds | null>(null);
  const floorPlan = useMemo(
    () =>
      manifest
        ? resolveBoardFloorPlan({ missionId: "floor-catalog-stress-2x2", assembledBoard, manifest })
        : null,
    [assembledBoard, manifest],
  );
  const { textureCounts, handleModularTextureState, handleScanTileLoadingState } =
    useCatalogTextureTracking(floorPlan, tiles);
  const metrics = useCatalogMetrics({
    query,
    manifest,
    manifestError,
    floorPlan,
    assembledBoard,
    textureCounts,
  });
  return {
    query,
    tiles,
    manifest,
    manifestError,
    bounds,
    setBounds,
    floorPlan,
    metrics,
    handleModularTextureState,
    handleScanTileLoadingState,
  };
}

export function FloorCatalogPreview() {
  const s = useCatalogPreviewState();

  useEffect(() => {
    window.__FLOOR_CATALOG_METRICS__ = s.metrics;
  }, [s.metrics]);

  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      {s.manifest && s.floorPlan ? (
        <CatalogPreviewCanvas
          query={s.query}
          manifest={s.manifest}
          floorPlan={s.floorPlan}
          tiles={s.tiles}
          bounds={s.bounds}
          onBoundsChange={s.setBounds}
          onScanState={s.handleScanTileLoadingState}
          onModularState={s.handleModularTextureState}
        />
      ) : null}
      <CatalogHudOverlay metrics={s.metrics} manifestError={s.manifestError} />
    </div>
  );
}
