import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Html } from "../HtmlOverlay";
import { DEFAULT_TILE_THICKNESS, type ZoneWorldBounds } from "../board";

export interface VaultChamber3DProps {
  readonly vaultId: string;
  readonly color: "yellow" | "violet";
  readonly bounds: ZoneWorldBounds;
  readonly isAccessible: boolean;
  readonly isOccupiedByActiveHero: boolean;
  readonly remainingArtifactsCount: number;
  readonly onPickupArtifact?: (vaultId: string) => void;
}

const VAULT_PALETTE = {
  yellow: {
    title: "Cripta Amarela",
    accent: "#e5b93b",
    rim: "#7c5f1e",
    floor: "#231e19",
  },
  violet: {
    title: "Cripta Violeta",
    accent: "#b576ec",
    rim: "#563274",
    floor: "#1e1a24",
  },
} as const;

export function VaultChamber3D({
  vaultId,
  color,
  bounds,
  isAccessible,
  isOccupiedByActiveHero,
  remainingArtifactsCount,
  onPickupArtifact,
}: VaultChamber3DProps) {
  const palette = VAULT_PALETTE[color];
  const frameThickness = 0.14;
  const wallHeight = 0.22;

  const geometries = useMemo(() => {
    const slab = new THREE.BoxGeometry(bounds.width, DEFAULT_TILE_THICKNESS, bounds.depth);
    const northSouthRim = new THREE.BoxGeometry(bounds.width, wallHeight, frameThickness);
    const eastWestRim = new THREE.BoxGeometry(
      frameThickness,
      wallHeight,
      Math.max(0.2, bounds.depth - frameThickness * 2),
    );
    const artifactGem = new THREE.OctahedronGeometry(0.2, 0);
    return { slab, northSouthRim, eastWestRim, artifactGem };
  }, [bounds.width, bounds.depth]);

  const materials = useMemo(() => {
    const floorMat = new THREE.MeshStandardMaterial({
      color: palette.floor,
      roughness: 0.86,
      metalness: 0.12,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: palette.rim,
      emissive: palette.accent,
      emissiveIntensity: isOccupiedByActiveHero ? 0.32 : isAccessible ? 0.22 : 0.06,
      roughness: 0.68,
      metalness: 0.28,
    });
    const artifactMat = new THREE.MeshStandardMaterial({
      color: palette.accent,
      emissive: palette.accent,
      emissiveIntensity: isOccupiedByActiveHero ? 0.75 : 0.4,
      roughness: 0.28,
      metalness: 0.65,
    });
    return { floorMat, rimMat, artifactMat };
  }, [palette.floor, palette.rim, palette.accent, isAccessible, isOccupiedByActiveHero]);

  useEffect(() => {
    return () => {
      geometries.slab.dispose();
      geometries.northSouthRim.dispose();
      geometries.eastWestRim.dispose();
      geometries.artifactGem.dispose();
    };
  }, [geometries]);

  useEffect(() => {
    return () => {
      materials.floorMat.dispose();
      materials.rimMat.dispose();
      materials.artifactMat.dispose();
    };
  }, [materials]);

  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const statusText =
    remainingArtifactsCount > 0
      ? isOccupiedByActiveHero
        ? `Artefato (${remainingArtifactsCount}) · Clique para coletar`
        : `Artefato disponível (${remainingArtifactsCount})`
      : "Câmara vazia";

  return (
    <group name={`vault-chamber-${vaultId}`} position={[bounds.center[0], 0, bounds.center[2]]}>
      <mesh
        geometry={geometries.slab}
        material={materials.floorMat}
        position={[0, -DEFAULT_TILE_THICKNESS / 2, 0]}
        receiveShadow
      />
      <mesh
        geometry={geometries.northSouthRim}
        material={materials.rimMat}
        position={[0, wallHeight / 2 - 0.04, -halfD + frameThickness / 2]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={geometries.northSouthRim}
        material={materials.rimMat}
        position={[0, wallHeight / 2 - 0.04, halfD - frameThickness / 2]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={geometries.eastWestRim}
        material={materials.rimMat}
        position={[-halfW + frameThickness / 2, wallHeight / 2 - 0.04, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={geometries.eastWestRim}
        material={materials.rimMat}
        position={[halfW - frameThickness / 2, wallHeight / 2 - 0.04, 0]}
        castShadow
        receiveShadow
      />

      {remainingArtifactsCount > 0 ? (
        <mesh
          geometry={geometries.artifactGem}
          material={materials.artifactMat}
          position={[halfW - 0.52, 0.34, -halfD + 0.52]}
          castShadow
          onClick={
            isOccupiedByActiveHero && onPickupArtifact
              ? (e) => {
                  e.stopPropagation();
                  if (e.delta < 5) onPickupArtifact(vaultId);
                }
              : undefined
          }
        />
      ) : null}

      <Html
        position={[0, 0.42, -halfD - 0.16]}
        center
        zIndexRange={[20, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          style={{
            padding: "3px 8px",
            borderRadius: "5px",
            background: "rgba(15, 12, 16, 0.92)",
            border: `1px solid ${palette.accent}`,
            color: "#f8edd8",
            fontSize: "10px",
            fontWeight: 700,
            whiteSpace: "nowrap",
            textAlign: "center",
          }}
        >
          <div>{palette.title}</div>
          <div style={{ fontSize: "9px", fontWeight: 500, opacity: 0.85 }}>{statusText}</div>
        </div>
      </Html>
    </group>
  );
}
