import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Html } from "../HtmlOverlay";
import { DEFAULT_TILE_THICKNESS, type ZoneWorldBounds } from "../board";
import { GltfPieceModel } from "./GltfPieceModel";
import {
  applyVaultChamberMaterials,
  computeVaultChamberScale,
  disposeVaultChamberMaterials,
  VAULT_CHAMBER_MODEL_PATH,
  VAULT_CHAMBER_ROTATION_Y,
  VAULT_CHAMBER_THEMES,
  type VaultChamberColor,
} from "./vaultChamberTheme";

export interface VaultChamber3DProps {
  readonly vaultId: string;
  readonly color: VaultChamberColor;
  readonly bounds: ZoneWorldBounds;
  readonly isAccessible: boolean;
  readonly isOccupiedByActiveHero: boolean;
  readonly remainingArtifactsCount: number;
  readonly onPickupArtifact?: (vaultId: string) => void;
}

const LANTERN_CORNER_SIGNS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

function createRadialGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  grad.addColorStop(0.35, "rgba(255, 255, 255, 0.45)");
  grad.addColorStop(0.7, "rgba(255, 255, 255, 0.12)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function syncVaultAuxiliaryMaterials(
  mats: {
    readonly rimMat: THREE.MeshStandardMaterial;
    readonly artifactMat: THREE.MeshStandardMaterial;
    readonly floorGlowMat: THREE.MeshBasicMaterial;
    readonly lanternHaloMat: THREE.SpriteMaterial;
  },
  isAccessible: boolean,
  isOccupiedByActiveHero: boolean,
): void {
  mats.rimMat.emissiveIntensity = isOccupiedByActiveHero ? 0.32 : isAccessible ? 0.22 : 0.06;
  mats.artifactMat.emissiveIntensity = isOccupiedByActiveHero ? 0.85 : 0.48;
  mats.floorGlowMat.opacity = isOccupiedByActiveHero ? 0.18 : isAccessible ? 0.13 : 0.09;
  mats.lanternHaloMat.opacity = isOccupiedByActiveHero ? 0.68 : isAccessible ? 0.56 : 0.44;
}

export function VaultChamber3D({
  vaultId,
  color,
  bounds,
  isAccessible,
  isOccupiedByActiveHero,
  remainingArtifactsCount,
  onPickupArtifact,
}: VaultChamber3DProps) {
  const theme = VAULT_CHAMBER_THEMES[color];
  const frameThickness = 0.14;
  const wallHeight = 0.22;
  const modelScale = computeVaultChamberScale(bounds.width);
  const sceneRef = useRef<THREE.Object3D | null>(null);

  const geometries = useMemo(() => {
    const slab = new THREE.BoxGeometry(bounds.width, DEFAULT_TILE_THICKNESS, bounds.depth);
    const northSouthRim = new THREE.BoxGeometry(bounds.width, wallHeight, frameThickness);
    const eastWestRim = new THREE.BoxGeometry(
      frameThickness,
      wallHeight,
      Math.max(0.2, bounds.depth - frameThickness * 2),
    );
    const artifactGem = new THREE.OctahedronGeometry(0.22, 0);
    const floorGlow = new THREE.PlaneGeometry(bounds.width * 0.78, bounds.depth * 0.78);
    return { slab, northSouthRim, eastWestRim, artifactGem, floorGlow };
  }, [bounds.width, bounds.depth]);

  const glowTexture = useMemo(() => createRadialGlowTexture(), []);

  const materials = useMemo(() => {
    const floorMat = new THREE.MeshStandardMaterial({
      color: theme.floor,
      roughness: 0.86,
      metalness: 0.12,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: theme.rim,
      emissive: theme.accent,
      emissiveIntensity: 0.06,
      roughness: 0.68,
      metalness: 0.28,
    });
    const artifactMat = new THREE.MeshStandardMaterial({
      color: theme.accent,
      emissive: theme.accent,
      emissiveIntensity: 0.48,
      roughness: 0.24,
      metalness: 0.65,
    });
    const floorGlowMat = new THREE.MeshBasicMaterial({
      color: theme.floorGlowColor,
      map: glowTexture,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lanternHaloMat = new THREE.SpriteMaterial({
      color: theme.lanternEmissive,
      map: glowTexture,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { floorMat, rimMat, artifactMat, floorGlowMat, lanternHaloMat };
  }, [
    theme.floor,
    theme.rim,
    theme.accent,
    theme.floorGlowColor,
    theme.lanternEmissive,
    glowTexture,
  ]);

  useEffect(() => {
    syncVaultAuxiliaryMaterials(materials, isAccessible, isOccupiedByActiveHero);
  }, [materials, isAccessible, isOccupiedByActiveHero]);

  useEffect(() => {
    return () => {
      geometries.slab.dispose();
      geometries.northSouthRim.dispose();
      geometries.eastWestRim.dispose();
      geometries.artifactGem.dispose();
      geometries.floorGlow.dispose();
    };
  }, [geometries]);

  useEffect(() => {
    return () => {
      materials.floorMat.dispose();
      materials.rimMat.dispose();
      materials.artifactMat.dispose();
      materials.floorGlowMat.dispose();
      materials.lanternHaloMat.dispose();
    };
  }, [materials]);

  useEffect(() => {
    return () => {
      glowTexture?.dispose();
    };
  }, [glowTexture]);

  const latestMaterialStateRef = useRef({ color, isAccessible, isOccupiedByActiveHero });

  useEffect(() => {
    latestMaterialStateRef.current = { color, isAccessible, isOccupiedByActiveHero };
  }, [color, isAccessible, isOccupiedByActiveHero]);

  const handleSceneReady = useCallback((scene: THREE.Object3D) => {
    sceneRef.current = scene;
    applyVaultChamberMaterials(scene, latestMaterialStateRef.current);
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    applyVaultChamberMaterials(scene, {
      color,
      isAccessible,
      isOccupiedByActiveHero,
    });
  }, [color, isAccessible, isOccupiedByActiveHero]);

  useEffect(() => {
    return () => {
      if (sceneRef.current) {
        disposeVaultChamberMaterials(sceneRef.current);
        sceneRef.current = null;
      }
    };
  }, []);

  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const lanternOffset = 1.12 * modelScale;
  const lanternHeight = 1.24 * modelScale;
  const lanternHaloSize = 0.78 * modelScale;

  const statusText =
    remainingArtifactsCount > 0
      ? isOccupiedByActiveHero
        ? `Artefato (${remainingArtifactsCount}) · Clique para coletar`
        : `Artefato disponível (${remainingArtifactsCount})`
      : "Câmara vazia";

  const proceduralFallback = (
    <group>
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
    </group>
  );

  return (
    <group name={`vault-chamber-${vaultId}`} position={[bounds.center[0], 0, bounds.center[2]]}>
      <GltfPieceModel
        previewPath={VAULT_CHAMBER_MODEL_PATH}
        scale={modelScale}
        rotationY={VAULT_CHAMBER_ROTATION_Y}
        yOffset={0}
        onSceneReady={handleSceneReady}
        fallback={proceduralFallback}
      />

      {/* Banho de luz aditivo sobre o piso de lajes (zero PointLights extras) */}
      <mesh
        geometry={geometries.floorGlow}
        material={materials.floorGlowMat}
        position={[0, 0.068 * modelScale, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={2}
      />

      {/* Halos leves nos 4 lampiões dos cantos (SpriteMaterial compartilhado, zero PointLights) */}
      {LANTERN_CORNER_SIGNS.map(([sx, sz]) => (
        <sprite
          key={`lantern-halo-${sx}-${sz}`}
          material={materials.lanternHaloMat}
          position={[sx * lanternOffset, lanternHeight, sz * lanternOffset]}
          scale={[lanternHaloSize, lanternHaloSize, 1]}
          renderOrder={3}
        />
      ))}

      {remainingArtifactsCount > 0 ? (
        <mesh
          geometry={geometries.artifactGem}
          material={materials.artifactMat}
          position={[halfW * 0.42, 0.34, -halfD * 0.42]}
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
        position={[0, 1.48 * modelScale, -halfD - 0.14]}
        center
        zIndexRange={[20, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          style={{
            padding: "3px 8px",
            borderRadius: "5px",
            background: "rgba(15, 12, 16, 0.92)",
            border: `1px solid ${theme.accent}`,
            color: "#f8edd8",
            fontSize: "10px",
            fontWeight: 700,
            whiteSpace: "nowrap",
            textAlign: "center",
          }}
        >
          <div>{theme.title}</div>
          <div style={{ fontSize: "9px", fontWeight: 500, opacity: 0.85 }}>{statusText}</div>
        </div>
      </Html>
    </group>
  );
}
