import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { AdditiveBlending, Group, MeshBasicMaterial, NormalBlending } from "three";
import { BatchedRenderer, type ParticleSystem } from "three.quarks";
import type { WorldVec3 } from "../board";
import { resolveCombatVfxPreset, type CombatVfxKind, type CombatVfxPreset } from "./boardEvents";
import {
  buildLayerSystem,
  createProceduralCloudTexture,
  createProceduralSparkTexture,
} from "./combatQuarksBuilder";

export { resolveCombatVfxPreset, type CombatVfxKind, type CombatVfxPreset };

export interface CombatQuarksEffectsProps {
  readonly kind: CombatVfxKind;
  readonly points: readonly WorldVec3[];
  readonly reduced?: boolean;
}

const MAX_BURST_POINTS = 8;

let cachedSparkTexture: ReturnType<typeof createProceduralSparkTexture> | undefined;
let cachedCloudTexture: ReturnType<typeof createProceduralCloudTexture> | undefined;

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

function createCombatMaterials(preset: CombatVfxPreset) {
  const sparkTexture = getSharedSparkTexture();
  const cloudTexture = getSharedCloudTexture();
  const sparkMaterial = new MeshBasicMaterial({
    map: sparkTexture ?? undefined,
    transparent: true,
    depthWrite: false,
    blending: preset.sparks.additive ? AdditiveBlending : NormalBlending,
    toneMapped: !preset.sparks.additive,
  });
  const cloudMaterial = new MeshBasicMaterial({
    map: cloudTexture ?? undefined,
    transparent: true,
    depthWrite: false,
    blending: preset.cloud.additive ? AdditiveBlending : NormalBlending,
    toneMapped: true,
  });
  return { sparkMaterial, cloudMaterial };
}

function mountCombatBurst(host: Group, kind: CombatVfxKind, points: readonly WorldVec3[]) {
  const preset = resolveCombatVfxPreset(kind);
  const { sparkMaterial, cloudMaterial } = createCombatMaterials(preset);
  const batchRenderer = new BatchedRenderer();
  host.add(batchRenderer);
  const systems: ParticleSystem[] = [];

  for (const point of points.slice(0, MAX_BURST_POINTS)) {
    const sparkSystem = buildLayerSystem(preset.sparks, sparkMaterial, preset.durationSec);
    sparkSystem.emitter.position.set(point[0], point[1] + preset.elevationY, point[2]);
    const cloudSystem = buildLayerSystem(preset.cloud, cloudMaterial, preset.durationSec);
    cloudSystem.emitter.position.set(
      point[0],
      point[1] + Math.max(0.12, preset.elevationY * 0.72),
      point[2],
    );
    host.add(sparkSystem.emitter, cloudSystem.emitter);
    batchRenderer.addSystem(sparkSystem);
    batchRenderer.addSystem(cloudSystem);
    systems.push(sparkSystem, cloudSystem);
  }

  const dispose = () => {
    for (const system of systems) {
      batchRenderer.deleteSystem(system);
      host.remove(system.emitter);
      system.dispose();
    }
    for (const batch of batchRenderer.batches) batch.dispose();
    host.remove(batchRenderer);
    sparkMaterial.dispose();
    cloudMaterial.dispose();
  };

  return { batchRenderer, durationSec: preset.durationSec + 0.18, dispose };
}

export function CombatQuarksEffects({ kind, points, reduced = false }: CombatQuarksEffectsProps) {
  const hostRef = useRef<Group>(null);
  const rendererRef = useRef<BatchedRenderer | null>(null);
  const elapsedRef = useRef(0);
  const durationRef = useRef(0);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (reduced || points.length === 0 || !hostRef.current) return () => {};
    elapsedRef.current = 0;
    const mounted = mountCombatBurst(hostRef.current, kind, points);
    rendererRef.current = mounted.batchRenderer;
    durationRef.current = mounted.durationSec;
    invalidate();
    return () => {
      rendererRef.current = null;
      mounted.dispose();
    };
  }, [kind, points, reduced, invalidate]);

  useFrame((_, delta) => {
    const renderer = rendererRef.current;
    if (reduced || !renderer) return;
    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;
    renderer.update(dt);
    if (elapsedRef.current < durationRef.current) invalidate();
  });

  if (reduced || points.length === 0) return null;
  return <group ref={hostRef} name={`combat-quarks-${kind}`} />;
}
