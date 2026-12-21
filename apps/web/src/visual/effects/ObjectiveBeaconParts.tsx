import { Html } from "../HtmlOverlay";
import { useMemo } from "react";
import type * as THREE from "three";
import { getOrCreateStandardMaterial, useEffectsResourcePool } from "./resources";
import type { BeaconVisualState } from "./stateMapping";

function useBookMaterials(pool: ReturnType<typeof useEffectsResourcePool>, hovered: boolean) {
  const bookCoverMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: "#2d201c",
        emissive: "#3d0e0a",
        emissiveIntensity: hovered ? 0.55 : 0.25,
        roughness: 0.72,
        metalness: 0.2,
      }),
    [pool, hovered],
  );
  const bookClaspMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: "#7a7270",
        emissive: "#ff5240",
        emissiveIntensity: hovered ? 0.45 : 0.18,
        roughness: 0.38,
        metalness: 0.75,
      }),
    [pool, hovered],
  );
  const bookPagesMaterial = useMemo(
    () => getOrCreateStandardMaterial(pool, { color: "#c9b896", roughness: 0.88, metalness: 0.05 }),
    [pool],
  );
  return { bookCoverMaterial, bookClaspMaterial, bookPagesMaterial };
}

export function useBeaconMaterials(visual: BeaconVisualState, hovered: boolean) {
  const pool = useEffectsResourcePool();
  const baseMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.baseColor,
        roughness: 0.82,
        metalness: 0.14,
      }),
    [pool, visual.baseColor],
  );
  const metalMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.metalColor,
        emissive: visual.status === "completed" ? visual.emissiveColor : "#000000",
        emissiveIntensity: visual.status === "completed" ? 0.35 : 0,
        roughness: 0.4,
        metalness: 0.65,
      }),
    [pool, visual.metalColor, visual.status, visual.emissiveColor],
  );
  const flameMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.flameColor,
        emissive: visual.emissiveColor,
        emissiveIntensity: visual.emissiveIntensity,
        roughness: 0.28,
        metalness: 0.08,
      }),
    [pool, visual.flameColor, visual.emissiveColor, visual.emissiveIntensity],
  );
  const bookMaterials = useBookMaterials(pool, hovered);
  return { pool, baseMaterial, metalMaterial, flameMaterial, ...bookMaterials };
}

export function ProceduralBeaconFallback({
  baseMaterial,
  metalMaterial,
}: {
  readonly baseMaterial: THREE.Material;
  readonly metalMaterial: THREE.Material;
}) {
  const pool = useEffectsResourcePool();
  return (
    <group>
      <mesh
        geometry={pool.geometries.beaconPedestal}
        material={baseMaterial}
        position={[0, 0.12, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.beaconBowl}
        material={metalMaterial}
        position={[0, 0.34, 0]}
        castShadow
      />
    </group>
  );
}

export function ProceduralBlackBookFallback({
  bookRef,
  bookCoverMaterial,
  bookPagesMaterial,
  bookClaspMaterial,
}: {
  readonly bookRef: React.RefObject<THREE.Group | null>;
  readonly bookCoverMaterial: THREE.Material;
  readonly bookPagesMaterial: THREE.Material;
  readonly bookClaspMaterial: THREE.Material;
}) {
  return (
    <group ref={bookRef} position={[0, 0.26, 0]} rotation={[0.16, 0.45, -0.08]}>
      <mesh material={bookCoverMaterial} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.09, 0.48]} />
      </mesh>
      <mesh material={bookPagesMaterial} position={[0.02, 0, 0]}>
        <boxGeometry args={[0.35, 0.068, 0.44]} />
      </mesh>
      <mesh material={bookClaspMaterial} position={[0.18, 0, -0.13]} castShadow>
        <boxGeometry args={[0.06, 0.105, 0.07]} />
      </mesh>
      <mesh material={bookClaspMaterial} position={[0.18, 0, 0.13]} castShadow>
        <boxGeometry args={[0.06, 0.105, 0.07]} />
      </mesh>
      <mesh material={bookClaspMaterial} position={[-0.19, 0, 0]} castShadow>
        <boxGeometry args={[0.04, 0.105, 0.5]} />
      </mesh>
    </group>
  );
}

export function ObjectiveBeaconLabel({
  displayLabel,
  ringColor,
}: {
  readonly displayLabel: string;
  readonly ringColor: string;
}) {
  return (
    <Html position={[0, 1.22, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        style={{
          padding: "3px 8px",
          borderRadius: "4px",
          background: "rgba(20, 15, 11, 0.92)",
          border: `1px solid ${ringColor}`,
          color: "#f7ebd5",
          fontSize: "11px",
          fontWeight: 700,
          whiteSpace: "nowrap",
          boxShadow: "0 2px 8px rgba(0,0,0,0.6)",
        }}
      >
        {displayLabel}
      </div>
    </Html>
  );
}
