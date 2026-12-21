import { Html } from "../HtmlOverlay";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { getCryptPieceAsset } from "../assets";
import { GltfPieceModel } from "./GltfPieceModel";
import { ObjectiveSealAura } from "./ObjectiveSealAura";
import { computeMarkerOffset } from "./positioning";
import { getOrCreateStandardMaterial, useEffectsResourcePool } from "./resources";
import {
  DEFAULT_TILE_SIZE,
  FLAT_TOKEN_BASE_Y,
  type MarkerSlot,
  type ZoneWorldBounds,
} from "./types";

export type CryptColor = "yellow" | "violet";

export const CRYPT_LEFT_LEAF_OPEN_RAD = -1.9;
export const CRYPT_RIGHT_LEAF_OPEN_RAD = 1.9;

export interface CryptMarker3DProps {
  readonly cryptId: string;
  readonly zone: ZoneWorldBounds;
  readonly color: CryptColor;
  readonly isOpen: boolean;
  readonly tileSize?: number;
  readonly slot?: MarkerSlot;
  readonly showLabel?: boolean;
  readonly onInteractCrypt?: (cryptId: string, zoneId: string) => void;
}

function useCryptLeafAnimation(isOpen: boolean) {
  const invalidate = useThree((store) => store.invalidate);
  const progressRef = useRef<number>(isOpen ? 1 : 0);
  const targetRef = useRef<number>(isOpen ? 1 : 0);
  const leftLeafRef = useRef<THREE.Object3D | null>(null);
  const rightLeafRef = useRef<THREE.Object3D | null>(null);

  useEffect(() => {
    targetRef.current = isOpen ? 1 : 0;
    invalidate();
  }, [isOpen, invalidate]);

  const applyRotations = useCallback((p: number) => {
    if (leftLeafRef.current) leftLeafRef.current.rotation.y = p * CRYPT_LEFT_LEAF_OPEN_RAD;
    if (rightLeafRef.current) rightLeafRef.current.rotation.y = p * CRYPT_RIGHT_LEAF_OPEN_RAD;
  }, []);

  const handleSceneReady = useCallback(
    (scene: THREE.Object3D) => {
      leftLeafRef.current = scene.getObjectByName("Alcapao_E") ?? null;
      rightLeafRef.current = scene.getObjectByName("Alcapao_D") ?? null;
      applyRotations(progressRef.current);
    },
    [applyRotations],
  );

  const handleFrameUpdate = useCallback(
    (_scene: THREE.Object3D, delta: number) => {
      const diff = targetRef.current - progressRef.current;
      if (Math.abs(diff) < 0.004) {
        if (progressRef.current !== targetRef.current) {
          progressRef.current = targetRef.current;
          applyRotations(progressRef.current);
        }
        return false;
      }
      progressRef.current += diff * Math.min(1, delta * 8);
      applyRotations(progressRef.current);
      return true;
    },
    [applyRotations],
  );

  return { handleSceneReady, handleFrameUpdate };
}

function CryptLabel({
  color,
  isOpen,
  accentColor,
}: {
  readonly color: CryptColor;
  readonly isOpen: boolean;
  readonly accentColor: string;
}) {
  return (
    <Html position={[0, 0.45, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        style={{
          padding: "2px 6px",
          borderRadius: "4px",
          background: "rgba(18, 13, 20, 0.9)",
          border: `1px solid ${accentColor}`,
          color: "#f7ecda",
          fontSize: "11px",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        Cripta {color === "violet" ? "Violeta" : "Amarela"} ({isOpen ? "Aberta" : "Fechada"})
      </div>
    </Html>
  );
}

function CryptMarkerBody(props: {
  readonly color: CryptColor;
  readonly isOpen: boolean;
  readonly hovered: boolean;
  readonly tileSize: number;
  readonly zone: ZoneWorldBounds;
  readonly accentColor: string;
  readonly showLabel: boolean;
  readonly handleSceneReady: (scene: THREE.Object3D) => void;
  readonly handleFrameUpdate: (scene: THREE.Object3D, delta: number) => boolean;
}) {
  const pool = useEffectsResourcePool();
  const pieceAsset = useMemo(() => getCryptPieceAsset(props.color, false), [props.color]);
  const sealKind = props.color === "violet" ? "vault_violet" : "vault_yellow";
  const fallbackMat = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: props.accentColor,
        emissive: props.hovered ? props.accentColor : "#000000",
        emissiveIntensity: props.hovered ? 0.35 : 0,
        roughness: 0.65,
        metalness: 0.3,
      }),
    [pool, props.accentColor, props.hovered],
  );
  return (
    <>
      <group position={[0, -FLAT_TOKEN_BASE_Y, 0]}>
        <ObjectiveSealAura
          kind={sealKind}
          active
          highlighted={props.hovered || props.isOpen}
          tileSize={props.tileSize}
          zoneBounds={{ width: props.zone.width, depth: props.zone.depth }}
          diameterScale={1.08}
          enablePointLight
        />
      </group>
      <GltfPieceModel
        previewPath={pieceAsset.path}
        scale={pieceAsset.scale}
        yOffset={pieceAsset.yOffset}
        onSceneReady={props.handleSceneReady}
        onFrameUpdate={props.handleFrameUpdate}
        fallback={
          <mesh
            geometry={pool.geometries.spawnBase}
            material={fallbackMat}
            position={[0, 0.03, 0]}
            receiveShadow
          />
        }
      />
      {props.showLabel && (
        <CryptLabel color={props.color} isOpen={props.isOpen} accentColor={props.accentColor} />
      )}
    </>
  );
}

export function CryptMarker3D(props: CryptMarker3DProps) {
  const { cryptId, zone, color, isOpen, onInteractCrypt } = props;
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const slot = props.slot ?? "center";
  const showLabel = props.showLabel ?? false;
  const [hovered, setHovered] = useState(false);
  const { handleSceneReady, handleFrameUpdate } = useCryptLeafAnimation(isOpen);
  const position = useMemo(
    () => computeMarkerOffset(zone, slot, { elevationY: FLAT_TOKEN_BASE_Y }),
    [zone, slot],
  );
  const accentColor = color === "violet" ? "#c084fc" : "#f5b942";
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta < 5 && onInteractCrypt) onInteractCrypt(cryptId, zone.zoneId);
  };

  return (
    <group
      name={`crypt-marker-${cryptId}`}
      position={position}
      onClick={onInteractCrypt ? handleClick : undefined}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (onInteractCrypt) setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        if (hovered) setHovered(false);
      }}
    >
      <CryptMarkerBody
        color={color}
        isOpen={isOpen}
        hovered={hovered}
        tileSize={tileSize}
        zone={zone}
        accentColor={accentColor}
        showLabel={showLabel}
        handleSceneReady={handleSceneReady}
        handleFrameUpdate={handleFrameUpdate}
      />
    </group>
  );
}
