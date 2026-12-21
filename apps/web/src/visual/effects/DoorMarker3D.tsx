import { Html } from "../HtmlOverlay";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { getDoorPieceAsset } from "../assets";
import { GltfPieceModel } from "./GltfPieceModel";
import { computeEdgeMidpoint } from "./positioning";
import { getOrCreateStandardMaterial, useEffectsResourcePool } from "./resources";
import { getDoorVisualState, type DoorVisualState } from "./stateMapping";
import {
  DEFAULT_TILE_SIZE,
  TABLETOP_SURFACE_Y,
  getArchitecturalScale,
  getTileScaleRatio,
  type DoorMarker3DProps,
} from "./types";

export const DOOR_LEAF_OPEN_RAD = -1.59;

export interface DoorMarker3DExtendedProps extends DoorMarker3DProps {
  readonly color?: "neutral" | "blue" | "green";
}

function useDoorLeafAnimation(state: DoorMarker3DProps["state"]) {
  const invalidate = useThree((store) => store.invalidate);
  const currentLeafRadRef = useRef<number>(state === "open" ? DOOR_LEAF_OPEN_RAD : 0);
  const targetLeafRadRef = useRef<number>(state === "open" ? DOOR_LEAF_OPEN_RAD : 0);
  const leafNodeRef = useRef<THREE.Object3D | null>(null);

  useEffect(() => {
    targetLeafRadRef.current = state === "open" ? DOOR_LEAF_OPEN_RAD : 0;
    invalidate();
  });

  const handleSceneReady = useCallback((scene: THREE.Object3D) => {
    const folha = scene.getObjectByName("Folha") ?? null;
    leafNodeRef.current = folha;
    if (folha) folha.rotation.y = currentLeafRadRef.current;
  }, []);

  const handleFrameUpdate = useCallback((_scene: THREE.Object3D, delta: number) => {
    const diff = targetLeafRadRef.current - currentLeafRadRef.current;
    if (Math.abs(diff) < 0.004) {
      if (currentLeafRadRef.current !== targetLeafRadRef.current) {
        currentLeafRadRef.current = targetLeafRadRef.current;
        if (leafNodeRef.current) leafNodeRef.current.rotation.y = currentLeafRadRef.current;
      }
      return false;
    }
    currentLeafRadRef.current += diff * Math.min(1, delta * 9);
    if (leafNodeRef.current) leafNodeRef.current.rotation.y = currentLeafRadRef.current;
    return true;
  }, []);

  return { handleSceneReady, handleFrameUpdate };
}

function useDoorFallbackMaterials(visual: DoorVisualState, highlighted: boolean, hovered: boolean) {
  const pool = useEffectsResourcePool();
  const frameMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.frameColor,
        roughness: 0.78,
        metalness: 0.18,
      }),
    [pool, visual.frameColor],
  );
  const leafMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.leafColor,
        emissive: highlighted || hovered ? visual.accentColor : visual.emissiveColor,
        emissiveIntensity: highlighted || hovered ? 0.45 : visual.emissiveIntensity,
        roughness: 0.68,
        metalness: 0.25,
      }),
    [
      pool,
      visual.leafColor,
      visual.accentColor,
      visual.emissiveColor,
      visual.emissiveIntensity,
      highlighted,
      hovered,
    ],
  );
  return { pool, frameMaterial, leafMaterial };
}

function DoorProceduralFallback(props: {
  readonly state: DoorMarker3DProps["state"];
  readonly visual: DoorVisualState;
  readonly highlighted: boolean;
  readonly hovered: boolean;
}) {
  const { pool, frameMaterial, leafMaterial } = useDoorFallbackMaterials(
    props.visual,
    props.highlighted,
    props.hovered,
  );
  return (
    <group>
      <mesh
        geometry={pool.geometries.doorThreshold}
        material={frameMaterial}
        position={[0, 0.02, 0]}
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.doorPost}
        material={frameMaterial}
        position={[-0.51, 0.46, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.doorPost}
        material={frameMaterial}
        position={[0.51, 0.46, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.doorLintel}
        material={frameMaterial}
        position={[0, 0.96, 0]}
        castShadow
      />
      <mesh
        geometry={pool.geometries.doorLeaf}
        material={leafMaterial}
        position={[0, 0.44, 0]}
        rotation={[0, props.state === "open" ? -Math.PI * 0.42 : 0, 0]}
        castShadow
      />
    </group>
  );
}

function DoorSymbolBadge({ visual }: { readonly visual: DoorVisualState }) {
  return (
    <Html position={[0, 0.86, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        aria-label={visual.label}
        style={{
          padding: "2px 6px",
          borderRadius: "4px",
          background: "rgba(20, 15, 12, 0.88)",
          border: `1px solid ${visual.accentColor}`,
          color: "#f5ead6",
          fontSize: "11px",
          fontWeight: 700,
          letterSpacing: "0.03em",
          whiteSpace: "nowrap",
        }}
      >
        {visual.symbolGlyph} {visual.label}
      </div>
    </Html>
  );
}

function DoorHitboxMesh(props: {
  readonly isClickable: boolean;
  readonly hovered: boolean;
  readonly setHovered: (v: boolean) => void;
  readonly onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const pool = useEffectsResourcePool();
  if (!props.isClickable) return null;
  return (
    <mesh
      geometry={pool.geometries.doorHitbox}
      material={pool.hitboxMaterial}
      position={[0, 0.36, 0]}
      onClick={props.onClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        props.setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        if (props.hovered) props.setHovered(false);
      }}
    />
  );
}

export function DoorMarker3D(props: DoorMarker3DExtendedProps) {
  const { doorId, state, fromZone, toZone, placementOverride, onOpenDoorIntent } = props;
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const color = props.color ?? "neutral";
  const interactive = props.interactive ?? true;
  const highlighted = props.highlighted ?? false;
  const showSymbolBadge = props.showSymbolBadge ?? false;
  const scale = props.scale ?? 1;

  const [hovered, setHovered] = useState(false);
  const { handleSceneReady, handleFrameUpdate } = useDoorLeafAnimation(state);
  const placement = useMemo(
    () => placementOverride ?? computeEdgeMidpoint(fromZone, toZone, TABLETOP_SURFACE_Y),
    [placementOverride, fromZone, toZone],
  );
  const visual = useMemo(() => getDoorVisualState(state), [state]);
  const isClickable = interactive && visual.canRequestOpen && Boolean(onOpenDoorIntent);
  const doorAsset = useMemo(() => getDoorPieceAsset(color, false), [color]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta >= 5 || !isClickable || !onOpenDoorIntent) return;
    onOpenDoorIntent({
      type: "OPEN_DOOR_INTENT",
      doorId,
      zones: [fromZone.zoneId, toZone.zoneId],
      currentState: state,
    });
  };

  return (
    <group
      name={`door-marker-${doorId}`}
      position={placement.position}
      rotation={[0, placement.rotationY, 0]}
      scale={[
        scale * getTileScaleRatio(tileSize),
        scale * getArchitecturalScale(tileSize),
        scale * getArchitecturalScale(tileSize),
      ]}
    >
      <GltfPieceModel
        previewPath={doorAsset.path}
        scale={doorAsset.scale}
        yOffset={doorAsset.yOffset}
        onSceneReady={handleSceneReady}
        onFrameUpdate={handleFrameUpdate}
        fallback={
          <DoorProceduralFallback
            state={state}
            visual={visual}
            highlighted={highlighted}
            hovered={hovered}
          />
        }
      />
      <DoorHitboxMesh
        isClickable={isClickable}
        hovered={hovered}
        setHovered={setHovered}
        onClick={handleClick}
      />
      {(showSymbolBadge || hovered) && <DoorSymbolBadge visual={visual} />}
    </group>
  );
}
