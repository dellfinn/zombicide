import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { attribute, clamp, float, length, pow, sin, step, uniform, uv } from "three/tsl";
import { getSharedGltfLoader } from "../assets/assetLoader";
import type { BoardBounds } from "../board";
import {
  computeOutskirtsPlacements,
  extractOutskirtsLights,
  validateOutskirtsPlacements,
  type OutskirtsExclusionZone,
  type OutskirtsPlacement,
} from "./outskirtsLayout";
import { applyOutskirtsThemeMaterials } from "./outskirtsMaterials";
import {
  buildOutskirtsInstancedMeshes,
  computeOutskirtsLightDecals,
  disposeInstancedMeshes,
  groupPlacementsByModelUrl,
  type OutskirtsLightDecalSpec,
} from "./outskirtsInstancing";
import { OutskirtsWindowGlows } from "./OutskirtsWindowGlows";

export interface OutskirtsRingProps {
  readonly bounds: BoardBounds;
  readonly seed?: number;
  readonly placements?: readonly OutskirtsPlacement[];
  readonly exclusionZones?: readonly OutskirtsExclusionZone[];
  readonly reducedMotion?: boolean;
  readonly isSceneReady?: boolean;
}

const glbCache = new Map<string, Promise<THREE.Group | null>>();

function parseGlbBuffer(buffer: ArrayBuffer, url: string): Promise<THREE.Group | null> {
  const loader = getSharedGltfLoader();
  return new Promise<THREE.Group | null>((resolve) => {
    loader.parse(
      buffer,
      "",
      (gltf) => {
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(scene);
        if (!box.isEmpty()) scene.position.y -= box.min.y;
        const wrapper = new THREE.Group();
        wrapper.add(scene);
        wrapper.updateMatrixWorld(true);
        applyOutskirtsThemeMaterials(wrapper);
        resolve(wrapper);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn(`[outskirts] Falha ao decodificar GLB ${url}:`, error);
        }
        resolve(null);
      },
    );
  });
}

async function fetchOutskirtsGlb(url: string): Promise<THREE.Group | null> {
  try {
    const response = await fetch(url, { method: "GET" });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) return null;

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < 12) return null;
    const header = new Uint8Array(buffer, 0, 4);
    const isGlb =
      header[0] === 0x67 && header[1] === 0x6c && header[2] === 0x54 && header[3] === 0x46;
    if (!isGlb) return null;
    return await parseGlbBuffer(buffer, url);
  } catch {
    return null;
  }
}

function loadOutskirtsGlb(url: string): Promise<THREE.Group | null> {
  const cached = glbCache.get(url);
  if (cached) return cached;
  const promise = fetchOutskirtsGlb(url);
  glbCache.set(url, promise);
  return promise;
}

const SCRATCH_DECAL_POS = new THREE.Vector3();
const SCRATCH_DECAL_QUAT = new THREE.Quaternion();
const SCRATCH_DECAL_SCALE = new THREE.Vector3();
const SCRATCH_DECAL_MAT = new THREE.Matrix4();
const SCRATCH_DECAL_COLOR = new THREE.Color();

interface LightDecalBatch {
  readonly mesh: THREE.InstancedMesh;
  readonly geometry: THREE.PlaneGeometry;
  readonly material: MeshBasicNodeMaterial;
  readonly uTime: { value: number };
}

function createLightDecalBatch(decals: readonly OutskirtsLightDecalSpec[]): LightDecalBatch | null {
  if (decals.length === 0) return null;

  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);

  const count = decals.length;
  const phases = new Float32Array(count);
  const intensities = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const decal = decals[i];
    phases[i] = decal.phase;
    intensities[i] = decal.intensity;
    SCRATCH_DECAL_COLOR.set(decal.color);
    colors[i * 3] = SCRATCH_DECAL_COLOR.r;
    colors[i * 3 + 1] = SCRATCH_DECAL_COLOR.g;
    colors[i * 3 + 2] = SCRATCH_DECAL_COLOR.b;
  }

  geometry.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
  geometry.setAttribute("aIntensity", new THREE.InstancedBufferAttribute(intensities, 1));
  geometry.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));

  const uTime = uniform(0);
  const aPhase = attribute("aPhase", "float");
  const aIntensity = attribute("aIntensity", "float");
  const aColor = attribute("aColor", "vec3");

  const flicker = float(1.0)
    .add(sin(uTime.mul(4.3).add(aPhase)).mul(0.07))
    .add(sin(uTime.mul(9.7).add(aPhase.mul(1.9))).mul(0.04));
  const vFlicker = aIntensity.mul(flicker);
  const dist = length(uv().sub(0.5).mul(2.0));
  const falloff = clamp(float(1.0).sub(dist), 0.0, 1.0);
  const core = pow(falloff, 3.2).mul(0.44);
  const halo = pow(falloff, 1.8).mul(0.26);
  const strength = core.add(halo).mul(vFlicker);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    alphaTest: 0.001,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.colorNode = aColor.mul(strength);
  material.opacityNode = strength.mul(step(dist, 1.0));

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = "outskirts-light-decals-instanced";
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  for (let i = 0; i < count; i++) {
    const decal = decals[i];
    const diameter = decal.radius * 2;
    SCRATCH_DECAL_POS.set(decal.position[0], decal.position[1], decal.position[2]);
    SCRATCH_DECAL_SCALE.set(diameter, 1, diameter);
    SCRATCH_DECAL_MAT.compose(SCRATCH_DECAL_POS, SCRATCH_DECAL_QUAT, SCRATCH_DECAL_SCALE);
    mesh.setMatrixAt(i, SCRATCH_DECAL_MAT);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return { mesh, geometry, material, uTime };
}

export function OutskirtsRing({
  bounds,
  seed = 1337,
  placements: providedPlacements,
  exclusionZones,
  reducedMotion = false,
  isSceneReady = true,
}: OutskirtsRingProps) {
  const invalidate = useThree((state) => state.invalidate);
  const placements = useMemo(
    () => providedPlacements ?? computeOutskirtsPlacements(bounds, seed, exclusionZones),
    [providedPlacements, bounds, seed, exclusionZones],
  );
  const placementGroups = useMemo(() => groupPlacementsByModelUrl(placements), [placements]);
  const lights = useMemo(() => extractOutskirtsLights(placements), [placements]);
  const lightDecals = useMemo(() => computeOutskirtsLightDecals(lights), [lights]);
  const lightDecalBatch = useMemo(() => createLightDecalBatch(lightDecals), [lightDecals]);
  const decalTimeRef = useRef<{ value: number } | null>(null);
  const [loadedMeshes, setLoadedMeshes] = useState<readonly THREE.InstancedMesh[]>([]);
  const [mountedCount, setMountedCount] = useState(0);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const validation = validateOutskirtsPlacements(placements, bounds, { exclusionZones });
    if (!validation.ok) {
      console.error("[outskirts] Sobreposição ou invasão detectada em runtime:", validation);
    }
  }, [placements, bounds, exclusionZones]);

  useEffect(() => {
    if (!isSceneReady) return () => {};
    let cancelled = false;
    const allBuiltMeshes: THREE.InstancedMesh[] = [];
    let yieldTimerId: number | null = null;

    const waitMs = (ms: number): Promise<void> =>
      new Promise<void>((resolve) => {
        yieldTimerId = window.setTimeout(() => {
          yieldTimerId = null;
          resolve();
        }, ms);
      });

    const loadChunk = async (chunkIndex: number): Promise<void> => {
      if (cancelled) return;
      const chunk = placementGroups.slice(chunkIndex, chunkIndex + CHUNK_SIZE);
      const entries = await Promise.all(
        chunk.map(async (group): Promise<readonly [string, THREE.Group | null]> => [
          group.modelUrl,
          await loadOutskirtsGlb(group.modelUrl),
        ]),
      );
      if (cancelled) return;
      const templatesByUrl = new Map<string, THREE.Group | null>(entries);
      const chunkMeshes = buildOutskirtsInstancedMeshes(chunk, templatesByUrl);
      if (chunkMeshes.length > 0) {
        allBuiltMeshes.push(...chunkMeshes);
        setLoadedMeshes([...allBuiltMeshes]);
      }
      if (chunkIndex + CHUNK_SIZE < placementGroups.length) {
        await waitMs(32);
      }
    };

    const CHUNK_SIZE = 2;
    const chunkStarts: number[] = [];
    for (let i = 0; i < placementGroups.length; i += CHUNK_SIZE) {
      chunkStarts.push(i);
    }

    void chunkStarts.reduce<Promise<void>>(
      (chain, startIdx) => chain.then(() => loadChunk(startIdx)),
      Promise.resolve(),
    );

    return () => {
      cancelled = true;
      if (yieldTimerId !== null) {
        window.clearTimeout(yieldTimerId);
      }
      disposeInstancedMeshes(allBuiltMeshes);
      setLoadedMeshes([]);
      setMountedCount(0);
    };
  }, [placementGroups, isSceneReady]);

  useEffect(() => {
    if (!isSceneReady || loadedMeshes.length === 0) return () => {};
    if (mountedCount >= loadedMeshes.length) return () => {};
    let cancelled = false;
    let timerId = 0;
    const BATCH_SIZE = 2;

    const advance = () => {
      if (cancelled) return;
      setMountedCount((prev) => {
        const next = Math.min(loadedMeshes.length, prev + BATCH_SIZE);
        if (next < loadedMeshes.length) {
          timerId = window.setTimeout(advance, 48);
        }
        return next;
      });
      invalidate();
    };

    timerId = window.setTimeout(advance, 32);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [isSceneReady, loadedMeshes.length, mountedCount, invalidate]);

  useEffect(() => {
    decalTimeRef.current = lightDecalBatch ? lightDecalBatch.uTime : null;
    return () => {
      decalTimeRef.current = null;
      if (!lightDecalBatch) return;
      lightDecalBatch.mesh.dispose();
      lightDecalBatch.geometry.dispose();
      lightDecalBatch.material.dispose();
    };
  }, [lightDecalBatch]);

  useFrame((state) => {
    if (reducedMotion || !decalTimeRef.current) return;
    decalTimeRef.current.value = state.clock.elapsedTime;
  });

  const visibleMeshes = isSceneReady && mountedCount > 0 ? loadedMeshes.slice(0, mountedCount) : [];
  const showOverlays = isSceneReady && mountedCount > 0;

  return (
    <group name="outskirts-ring">
      {visibleMeshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
      {showOverlays ? (
        <OutskirtsWindowGlows placements={placements} reducedMotion={reducedMotion} />
      ) : null}
      {showOverlays && lightDecalBatch ? <primitive object={lightDecalBatch.mesh} /> : null}
    </group>
  );
}
