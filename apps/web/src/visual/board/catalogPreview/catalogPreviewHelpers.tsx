import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  DEFAULT_FLOOR_MANIFEST,
  FLOOR_MANIFEST_PUBLIC_PATH,
  parseFloorManifest,
  type BoardFloorPlan,
  type FloorRenderMode,
  type FloorTextureManifest,
} from "../floor";
import type { ModularTextureStateEvent } from "../modular";
import type {
  BoardBounds,
  BoardLightingPreset,
  BoardTileData,
  BoardTileLoadingChangeEvent,
} from "../types";

export type CatalogPreviewView = "ortho" | "iso";

export interface FloorCatalogMetrics {
  readonly ready: boolean;
  readonly renderMode: FloorRenderMode;
  readonly view: CatalogPreviewView;
  readonly lighting: BoardLightingPreset;
  readonly zoneCount: number;
  readonly transitionCount: number;
  readonly doorExclusionCount: number;
  readonly decalCount: number;
  readonly validationPassed: boolean;
  readonly loadedTextures: number;
  readonly failedTextures: number;
}

export interface CatalogQueryParams {
  readonly view: CatalogPreviewView;
  readonly lighting: BoardLightingPreset;
  readonly mode: FloorRenderMode;
}

export interface TextureCounts {
  readonly loaded: number;
  readonly failed: number;
  readonly settled: boolean;
}

export function parseQueryParams(): CatalogQueryParams {
  const params = new URLSearchParams(window.location.search);
  const view: CatalogPreviewView = params.get("view") === "iso" ? "iso" : "ortho";
  const rawLighting = params.get("lighting");
  const lighting: BoardLightingPreset =
    rawLighting === "medieval-warm" ||
    rawLighting === "twilight" ||
    rawLighting === "torchlight" ||
    rawLighting === "neutral-inspection"
      ? rawLighting
      : "neutral-inspection";
  const mode: FloorRenderMode =
    params.get("mode") === "reference-scan" ? "reference-scan" : "modular-pbr";
  return { view, lighting, mode };
}

function configureCatalogCamera(
  camera: THREE.Camera,
  view: CatalogPreviewView,
  width: number,
  depth: number,
  viewportWidth: number,
  viewportHeight: number,
): void {
  if (view === "ortho" && camera instanceof THREE.OrthographicCamera) {
    const margin = 1.16;
    camera.zoom = Math.max(
      10,
      Math.min(viewportWidth / (width * margin), viewportHeight / (depth * margin)),
    );
    camera.position.set(0, 22, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  } else if (view === "iso" && camera instanceof THREE.PerspectiveCamera) {
    const span = Math.max(width, depth);
    camera.position.set(span * 0.85, span * 1.05, span * 0.92);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
}

export function CatalogCameraRig({
  view,
  bounds,
}: {
  readonly view: CatalogPreviewView;
  readonly bounds: BoardBounds | null;
}) {
  const { camera, size, invalidate } = useThree();

  useEffect(() => {
    configureCatalogCamera(
      camera,
      view,
      bounds?.width ?? 10,
      bounds?.depth ?? 10,
      size.width,
      size.height,
    );
    invalidate();
  }, [view, bounds, camera, size.width, size.height, invalidate]);

  return view === "iso" ? (
    <OrbitControls makeDefault target={[0, 0, 0]} enableDamping={false} />
  ) : null;
}

function formatStatsSummary(metrics: FloorCatalogMetrics): string {
  return [
    `modo=${metrics.renderMode}`,
    `vista=${metrics.view}`,
    `luz=${metrics.lighting}`,
    `zonas=${metrics.zoneCount}`,
    `trans=${metrics.transitionCount}`,
    `portas=${metrics.doorExclusionCount}`,
    `decals=${metrics.decalCount}`,
    `tex=${metrics.loadedTextures} (err=${metrics.failedTextures})`,
    `valid=${metrics.validationPassed ? "ok" : "fail"}`,
  ].join(" · ");
}

export function useFloorManifestLoader() {
  const [manifest, setManifest] = useState<FloorTextureManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadManifest(): Promise<void> {
      try {
        const res = await fetch(FLOOR_MANIFEST_PUBLIC_PATH);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} ao carregar ${FLOOR_MANIFEST_PUBLIC_PATH}`);
        }
        const json: unknown = await res.json();
        const parsed = parseFloorManifest(json);
        if (!cancelled) setManifest(parsed);
      } catch (err: unknown) {
        if (!cancelled) {
          setManifestError(err instanceof Error ? err.message : String(err));
          setManifest(DEFAULT_FLOOR_MANIFEST);
        }
      }
    }
    void loadManifest();
    return () => {
      cancelled = true;
    };
  }, []);

  return { manifest, manifestError };
}

function countSettledStates(
  keys: Iterable<string>,
  map: ReadonlyMap<string, string>,
  fallbackState: string,
  expectedSize: number,
): TextureCounts {
  let loaded = 0;
  let failed = 0;
  let settledCount = 0;
  for (const key of keys) {
    const st = map.get(key);
    if (st === "loaded") {
      loaded += 1;
      settledCount += 1;
    } else if (st === "error") {
      failed += 1;
      settledCount += 1;
    } else if (st === fallbackState) {
      settledCount += 1;
    }
  }
  return { loaded, failed, settled: expectedSize > 0 && settledCount >= expectedSize };
}

function collectExpectedModularKeys(floorPlan: BoardFloorPlan | null): Set<string> {
  const keys = new Set<string>();
  if (!floorPlan) return keys;
  for (const z of floorPlan.zones) keys.add(`variant:${z.variantId}`);
  for (const d of floorPlan.decals) keys.add(`decal:${d.decalId}`);
  return keys;
}

export function useCatalogTextureTracking(
  floorPlan: BoardFloorPlan | null,
  tiles: readonly BoardTileData[],
) {
  const modularStatesRef = useRef<Map<string, ModularTextureStateEvent["state"]>>(new Map());
  const scanStatesRef = useRef<Map<string, BoardTileLoadingChangeEvent["state"]>>(new Map());
  const [textureCounts, setTextureCounts] = useState<TextureCounts>({
    loaded: 0,
    failed: 0,
    settled: false,
  });
  const expectedModularAssets = useMemo(() => collectExpectedModularKeys(floorPlan), [floorPlan]);

  const handleModularTextureState = useCallback(
    (event: ModularTextureStateEvent) => {
      modularStatesRef.current.set(`${event.assetType}:${event.assetKey}`, event.state);
      setTextureCounts(
        countSettledStates(
          expectedModularAssets,
          modularStatesRef.current,
          "fallback",
          expectedModularAssets.size,
        ),
      );
    },
    [expectedModularAssets],
  );

  const handleScanTileLoadingState = useCallback(
    (event: BoardTileLoadingChangeEvent) => {
      scanStatesRef.current.set(event.tileId, event.state);
      setTextureCounts(
        countSettledStates(
          tiles.map((t) => t.id),
          scanStatesRef.current,
          "missing",
          tiles.length,
        ),
      );
    },
    [tiles],
  );

  return { textureCounts, handleModularTextureState, handleScanTileLoadingState };
}

export function useSettledReadyFlag(isSettled: boolean): boolean {
  const [frameReady, setFrameReady] = useState(false);

  useEffect(() => {
    if (!isSettled) return () => {};
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setFrameReady(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [isSettled]);

  return isSettled && frameReady;
}

export function CatalogHudOverlay({
  metrics,
  manifestError,
}: {
  readonly metrics: FloorCatalogMetrics;
  readonly manifestError: string | null;
}) {
  return (
    <div
      data-testid="floor-catalog-hud"
      style={{
        position: "absolute",
        top: 10,
        left: 10,
        padding: "6px 10px",
        borderRadius: 6,
        background: "rgba(18, 15, 12, 0.82)",
        border: "1px solid rgba(196, 164, 112, 0.35)",
        fontSize: 12,
        lineHeight: 1.4,
        pointerEvents: "none",
        color: "#e8dfd1",
      }}
    >
      <div>
        <strong>Floor Catalog Preview</strong> · {metrics.ready ? "READY" : "LOADING"}
      </div>
      <div style={{ opacity: 0.88 }}>{formatStatsSummary(metrics)}</div>
      {manifestError !== null && manifestError.length > 0 ? (
        <div style={{ color: "#f87171" }}>Manifesto: {manifestError}</div>
      ) : null}
    </div>
  );
}
