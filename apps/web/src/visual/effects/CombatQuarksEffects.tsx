import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Group } from "three";
import type { WorldVec3 } from "../board";
import { resolveCombatVfxPreset, type CombatVfxKind, type CombatVfxPreset } from "./boardEvents";
import {
  buildCombatBurstLayer,
  createCombatParticleMaterial,
  createProceduralCloudTexture,
  createProceduralSparkTexture,
  type CombatBurstLayerHandle,
} from "./combatQuarksBuilder";

export {
  createCombatParticleMaterial,
  resolveCombatVfxPreset,
  type CombatVfxKind,
  type CombatVfxPreset,
};

export interface CombatQuarksEffectsProps {
  readonly kind: CombatVfxKind;
  readonly points: readonly WorldVec3[];
  readonly reduced?: boolean;
}

const MAX_BURST_POINTS = 8;

let cachedSparkTexture: ReturnType<typeof createProceduralSparkTexture> | undefined;
let cachedCloudTexture: ReturnType<typeof createProceduralCloudTexture> | undefined;
const sharedBurstMaterials = new Map<string, ReturnType<typeof createCombatParticleMaterial>>();

function getSharedSparkTexture() {
  if (cachedSparkTexture === undefined) {
    cachedSparkTexture = createProceduralSparkTexture();
  }
  return cachedSparkTexture;
}

function getSharedCloudTexture() {
  if (cachedCloudTexture === undefined) {
    cachedCloudTexture = createProceduralCloudTexture();
  }
  return cachedCloudTexture;
}

function getSharedBurstMaterial(
  kind: "spark" | "cloud",
  additive: boolean,
): ReturnType<typeof createCombatParticleMaterial> {
  const key = `${kind}:${additive ? "add" : "norm"}`;
  const existing = sharedBurstMaterials.get(key);
  if (existing) return existing;
  const material = createCombatParticleMaterial({
    map: kind === "spark" ? getSharedSparkTexture() : getSharedCloudTexture(),
    additive,
  });
  sharedBurstMaterials.set(key, material);
  return material;
}

interface MountedCombatBurst {
  readonly update: (dt: number) => void;
  readonly durationSec: number;
  readonly dispose: () => void;
}

function mountCombatBurst(
  host: Group,
  kind: CombatVfxKind,
  points: readonly WorldVec3[],
): MountedCombatBurst {
  const preset = resolveCombatVfxPreset(kind);
  const origins = points.slice(0, MAX_BURST_POINTS);
  const sparkMaterial = getSharedBurstMaterial("spark", preset.sparks.additive);
  const cloudMaterial = getSharedBurstMaterial("cloud", preset.cloud.additive);

  const sparksLayer: CombatBurstLayerHandle = buildCombatBurstLayer({
    layer: preset.sparks,
    origins,
    elevationY: preset.elevationY,
    material: sparkMaterial,
    name: `combat-burst-sparks-${kind}`,
  });
  const cloudLayer: CombatBurstLayerHandle = buildCombatBurstLayer({
    layer: preset.cloud,
    origins,
    elevationY: Math.max(0.12, preset.elevationY * 0.72),
    material: cloudMaterial,
    name: `combat-burst-cloud-${kind}`,
  });

  host.add(sparksLayer.mesh, cloudLayer.mesh);

  return {
    update: (dt: number) => {
      sparksLayer.update(dt);
      cloudLayer.update(dt);
    },
    durationSec: preset.durationSec + 0.18,
    dispose: () => {
      host.remove(sparksLayer.mesh, cloudLayer.mesh);
      sparksLayer.dispose();
      cloudLayer.dispose();
    },
  };
}

export function CombatQuarksEffects({ kind, points, reduced = false }: CombatQuarksEffectsProps) {
  const hostRef = useRef<Group>(null);
  const burstRef = useRef<MountedCombatBurst | null>(null);
  const elapsedRef = useRef(0);
  const durationRef = useRef(0);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (reduced || points.length === 0 || !hostRef.current) return () => {};
    elapsedRef.current = 0;
    const mounted = mountCombatBurst(hostRef.current, kind, points);
    burstRef.current = mounted;
    durationRef.current = mounted.durationSec;
    invalidate();
    return () => {
      burstRef.current = null;
      mounted.dispose();
    };
  }, [kind, points, reduced, invalidate]);

  useFrame((_, delta) => {
    const burst = burstRef.current;
    if (reduced || !burst) return;
    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;
    burst.update(dt);
    if (elapsedRef.current < durationRef.current) invalidate();
  });

  if (reduced || points.length === 0) return null;
  return <group ref={hostRef} name={`combat-quarks-${kind}`} />;
}
