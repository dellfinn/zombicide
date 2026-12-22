import { createContext, useContext, useEffect, useMemo } from "react";
import * as THREE from "three";

export interface EffectsGeometrySet {
  readonly doorPost: THREE.BoxGeometry;
  readonly doorLintel: THREE.BoxGeometry;
  readonly doorThreshold: THREE.BoxGeometry;
  readonly doorLeaf: THREE.BoxGeometry;
  readonly doorHardware: THREE.BoxGeometry;
  readonly doorPadlockBody: THREE.BoxGeometry;
  readonly doorPadlockShackle: THREE.TorusGeometry;
  readonly doorHitbox: THREE.BoxGeometry;
  readonly beaconPedestal: THREE.CylinderGeometry;
  readonly beaconBowl: THREE.CylinderGeometry;
  readonly beaconFlame: THREE.OctahedronGeometry;
  readonly beaconInnerFlame: THREE.ConeGeometry;
  readonly beaconCrest: THREE.TorusGeometry;
  readonly cartBody: THREE.BoxGeometry;
  readonly cartCanopy: THREE.CylinderGeometry;
  readonly cartWheel: THREE.CylinderGeometry;
  readonly exitPillar: THREE.BoxGeometry;
  readonly exitBanner: THREE.BoxGeometry;
  readonly exitPad: THREE.CylinderGeometry;
  readonly noiseDisc: THREE.CylinderGeometry;
  readonly noiseWaveInner: THREE.TorusGeometry;
  readonly noiseWaveOuter: THREE.TorusGeometry;
  readonly noiseCenterPip: THREE.CylinderGeometry;
  readonly spawnBase: THREE.CylinderGeometry;
  readonly spawnOuterRing: THREE.TorusGeometry;
  readonly spawnInnerRing: THREE.TorusGeometry;
  readonly spawnSpike: THREE.ConeGeometry;
}

export interface EffectsResourcePool {
  readonly geometries: EffectsGeometrySet;
  readonly hitboxMaterial: THREE.MeshBasicMaterial;
  readonly materials: Map<string, THREE.MeshStandardMaterial>;
  disposed: boolean;
}

export function createEffectsResourcePool(): EffectsResourcePool {
  const geometries: EffectsGeometrySet = {
    doorPost: new THREE.BoxGeometry(0.14, 0.92, 0.16),
    doorLintel: new THREE.BoxGeometry(1.16, 0.14, 0.18),
    doorThreshold: new THREE.BoxGeometry(1.12, 0.04, 0.24),
    doorLeaf: new THREE.BoxGeometry(0.45, 0.84, 0.08),
    doorHardware: new THREE.BoxGeometry(0.16, 0.06, 0.12),
    doorPadlockBody: new THREE.BoxGeometry(0.18, 0.18, 0.13),
    doorPadlockShackle: new THREE.TorusGeometry(0.068, 0.022, 8, 16, Math.PI),
    doorHitbox: new THREE.BoxGeometry(0.82, 0.72, 0.34),

    beaconPedestal: new THREE.CylinderGeometry(0.34, 0.44, 0.24, 8),
    beaconBowl: new THREE.CylinderGeometry(0.4, 0.25, 0.22, 8),
    beaconFlame: new THREE.OctahedronGeometry(0.24, 0),
    beaconInnerFlame: new THREE.ConeGeometry(0.14, 0.34, 6),
    beaconCrest: new THREE.TorusGeometry(0.38, 0.042, 8, 20),

    cartBody: new THREE.BoxGeometry(0.84, 0.32, 0.52),
    cartCanopy: new THREE.CylinderGeometry(0.25, 0.25, 0.8, 10, 1, false, 0, Math.PI),
    cartWheel: new THREE.CylinderGeometry(0.17, 0.17, 0.07, 12),

    exitPillar: new THREE.BoxGeometry(0.13, 0.82, 0.13),
    exitBanner: new THREE.BoxGeometry(0.72, 0.18, 0.08),
    exitPad: new THREE.CylinderGeometry(0.52, 0.56, 0.06, 16),

    noiseDisc: new THREE.CylinderGeometry(0.38, 0.42, 0.07, 20),
    noiseWaveInner: new THREE.TorusGeometry(0.17, 0.022, 8, 20),
    noiseWaveOuter: new THREE.TorusGeometry(0.29, 0.024, 8, 24),
    noiseCenterPip: new THREE.CylinderGeometry(0.065, 0.065, 0.09, 12),

    spawnBase: new THREE.CylinderGeometry(0.54, 0.6, 0.06, 8),
    spawnOuterRing: new THREE.TorusGeometry(0.46, 0.036, 8, 24),
    spawnInnerRing: new THREE.TorusGeometry(0.26, 0.026, 8, 16),
    spawnSpike: new THREE.ConeGeometry(0.08, 0.22, 4),
  };

  const hitboxMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    visible: false,
  });

  return {
    geometries,
    hitboxMaterial,
    materials: new Map<string, THREE.MeshStandardMaterial>(),
    disposed: false,
  };
}

export interface StandardMaterialKey {
  readonly color: string;
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
  readonly roughness?: number;
  readonly metalness?: number;
  readonly polygonOffset?: boolean;
}

export function getOrCreateStandardMaterial(
  pool: EffectsResourcePool,
  spec: StandardMaterialKey,
): THREE.MeshStandardMaterial {
  const emissive = spec.emissive ?? "#000000";
  const emissiveIntensity = spec.emissiveIntensity ?? 0;
  const roughness = spec.roughness ?? 0.65;
  const metalness = spec.metalness ?? 0.22;
  const polygonOffset = spec.polygonOffset === true;

  const key = `${spec.color}|${emissive}|${emissiveIntensity.toFixed(2)}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${polygonOffset ? "1" : "0"}`;
  const cached = pool.materials.get(key);
  if (cached) {
    return cached;
  }

  const material = new THREE.MeshStandardMaterial({
    color: spec.color,
    emissive,
    emissiveIntensity,
    roughness,
    metalness,
    flatShading: true,
    polygonOffset,
    polygonOffsetFactor: polygonOffset ? -1 : 0,
    polygonOffsetUnits: polygonOffset ? -1 : 0,
  });
  pool.materials.set(key, material);
  return material;
}

export function disposeEffectsResourcePool(pool: EffectsResourcePool): void {
  if (pool.disposed) {
    return;
  }
  for (const geometry of Object.values(pool.geometries)) {
    if (geometry instanceof THREE.BufferGeometry) {
      geometry.dispose();
    }
  }
  pool.hitboxMaterial.dispose();
  for (const material of pool.materials.values()) {
    material.dispose();
  }
  pool.materials.clear();
  pool.disposed = true;
}

export const EffectsResourceContext = createContext<EffectsResourcePool | null>(null);

export function useEffectsResourcePool(): EffectsResourcePool {
  const sharedPool = useContext(EffectsResourceContext);
  const localPool = useMemo(() => (sharedPool ? null : createEffectsResourcePool()), [sharedPool]);

  useEffect(() => {
    if (!localPool) {
      return () => {};
    }
    return () => {
      disposeEffectsResourcePool(localPool);
    };
  }, [localPool]);

  return sharedPool ?? localPool!;
}
