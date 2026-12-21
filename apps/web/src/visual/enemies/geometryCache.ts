import * as THREE from "three";
import { ENEMY_ARCHETYPE_SPECS } from "./archetypes";
import type { EnemyArchetype } from "./types";

export interface EnemyArchetypeMaterials {
  readonly plinth: THREE.MeshStandardMaterial;
  readonly baseRing: THREE.MeshStandardMaterial;
  readonly skin: THREE.MeshStandardMaterial;
  readonly garment: THREE.MeshStandardMaterial;
  readonly accent: THREE.MeshStandardMaterial;
  readonly eyeGlow: THREE.MeshStandardMaterial;
  readonly targetRing: THREE.MeshBasicMaterial;
}

export interface EnemySharedGeometries {
  readonly cylinder12: THREE.CylinderGeometry;
  readonly cylinder8: THREE.CylinderGeometry;
  readonly box: THREE.BoxGeometry;
  readonly cone6: THREE.ConeGeometry;
  readonly cone8: THREE.ConeGeometry;
  readonly dodeca: THREE.DodecahedronGeometry;
  readonly octa: THREE.OctahedronGeometry;
  readonly targetRing: THREE.RingGeometry;
}

export interface EnemyAssetCache {
  readonly geometries: EnemySharedGeometries;
  readonly materials: Readonly<Record<EnemyArchetype, EnemyArchetypeMaterials>>;
  readonly hitColliderMaterial: THREE.MeshBasicMaterial;
  readonly dispose: () => void;
}

function createArchetypeMaterials(archetype: EnemyArchetype): EnemyArchetypeMaterials {
  const { palette } = ENEMY_ARCHETYPE_SPECS[archetype];
  return {
    plinth: new THREE.MeshStandardMaterial({
      color: palette.plinth,
      roughness: 0.78,
      metalness: 0.42,
      flatShading: true,
    }),
    baseRing: new THREE.MeshStandardMaterial({
      color: palette.baseRing,
      roughness: 0.52,
      metalness: 0.35,
      flatShading: true,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: palette.skin,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
    }),
    garment: new THREE.MeshStandardMaterial({
      color: palette.garment,
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.6,
      metalness: 0.25,
      flatShading: true,
    }),
    eyeGlow: new THREE.MeshStandardMaterial({
      color: palette.eyeGlow,
      emissive: palette.eyeGlow,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.1,
    }),
    targetRing: new THREE.MeshBasicMaterial({
      color: palette.targetHighlight,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };
}

function createSharedGeometries(): EnemySharedGeometries {
  return {
    cylinder12: new THREE.CylinderGeometry(1, 1, 1, 12),
    cylinder8: new THREE.CylinderGeometry(1, 1, 1, 8),
    box: new THREE.BoxGeometry(1, 1, 1),
    cone6: new THREE.ConeGeometry(1, 1, 6),
    cone8: new THREE.ConeGeometry(1, 1, 8),
    dodeca: new THREE.DodecahedronGeometry(1, 0),
    octa: new THREE.OctahedronGeometry(1, 0),
    targetRing: new THREE.RingGeometry(0.86, 1.08, 24),
  };
}

function disposeSharedGeometries(geometries: EnemySharedGeometries): void {
  geometries.cylinder12.dispose();
  geometries.cylinder8.dispose();
  geometries.box.dispose();
  geometries.cone6.dispose();
  geometries.cone8.dispose();
  geometries.dodeca.dispose();
  geometries.octa.dispose();
  geometries.targetRing.dispose();
}

function disposeMaterialSet(matSet: EnemyArchetypeMaterials): void {
  matSet.plinth.dispose();
  matSet.baseRing.dispose();
  matSet.skin.dispose();
  matSet.garment.dispose();
  matSet.accent.dispose();
  matSet.eyeGlow.dispose();
  matSet.targetRing.dispose();
}

export function createEnemyAssetCache(): EnemyAssetCache {
  const geometries = createSharedGeometries();
  const materials: Record<EnemyArchetype, EnemyArchetypeMaterials> = {
    walker: createArchetypeMaterials("walker"),
    runner: createArchetypeMaterials("runner"),
    fatty: createArchetypeMaterials("fatty"),
    necromancer: createArchetypeMaterials("necromancer"),
    abomination: createArchetypeMaterials("abomination"),
    generic: createArchetypeMaterials("generic"),
  };
  const hitColliderMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    disposeSharedGeometries(geometries);
    for (const matSet of Object.values(materials)) {
      disposeMaterialSet(matSet);
    }
    hitColliderMaterial.dispose();
  };

  return { geometries, materials, hitColliderMaterial, dispose };
}

export function disposeEnemyAssetCache(cache: EnemyAssetCache): void {
  cache.dispose();
}
