import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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
}

const loader = new GLTFLoader();
const glbCache = new Map<string, Promise<THREE.Group | null>>();

function parseGlbBuffer(buffer: ArrayBuffer): Promise<THREE.Group | null> {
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
      () => {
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
    return await parseGlbBuffer(buffer);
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

const LIGHT_DECAL_VERTEX_SHADER = `
attribute float aPhase;
attribute float aIntensity;
attribute vec3 aColor;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vFlicker;

void main() {
  vUv = uv;
  vColor = aColor;
  float flicker =
    1.0 +
    0.07 * sin(uTime * 4.3 + aPhase) +
    0.04 * sin(uTime * 9.7 + aPhase * 1.9);
  vFlicker = aIntensity * flicker;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const LIGHT_DECAL_FRAGMENT_SHADER = `
varying vec2 vUv;
varying vec3 vColor;
varying float vFlicker;

void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float dist = length(centered);
  if (dist >= 1.0) discard;
  float core = pow(1.0 - dist, 3.2) * 0.44;
  float halo = pow(1.0 - dist, 1.8) * 0.26;
  float strength = (core + halo) * vFlicker;
  gl_FragColor = vec4(vColor * strength, strength);
}
`;

const SCRATCH_DECAL_POS = new THREE.Vector3();
const SCRATCH_DECAL_QUAT = new THREE.Quaternion();
const SCRATCH_DECAL_SCALE = new THREE.Vector3();
const SCRATCH_DECAL_MAT = new THREE.Matrix4();
const SCRATCH_DECAL_COLOR = new THREE.Color();

interface LightDecalBatch {
  readonly mesh: THREE.InstancedMesh;
  readonly geometry: THREE.PlaneGeometry;
  readonly material: THREE.ShaderMaterial;
  readonly uTime: THREE.IUniform<number>;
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

  const uTime: THREE.IUniform<number> = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
    },
    vertexShader: LIGHT_DECAL_VERTEX_SHADER,
    fragmentShader: LIGHT_DECAL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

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
  const decalTimeRef = useRef<THREE.IUniform<number> | null>(null);
  const [instancedMeshes, setInstancedMeshes] = useState<readonly THREE.InstancedMesh[]>([]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const validation = validateOutskirtsPlacements(placements, bounds, { exclusionZones });
    if (!validation.ok) {
      console.error("[outskirts] Sobreposição ou invasão detectada em runtime:", validation);
    }
  }, [placements, bounds, exclusionZones]);

  useEffect(() => {
    let cancelled = false;
    let builtMeshes: readonly THREE.InstancedMesh[] = [];

    async function loadAndBuild(): Promise<void> {
      const entries = await Promise.all(
        placementGroups.map(async (group): Promise<readonly [string, THREE.Group | null]> => [
          group.modelUrl,
          await loadOutskirtsGlb(group.modelUrl),
        ]),
      );
      if (cancelled) return;
      const templatesByUrl = new Map<string, THREE.Group | null>(entries);
      builtMeshes = buildOutskirtsInstancedMeshes(placementGroups, templatesByUrl);
      setInstancedMeshes(builtMeshes);
      invalidate();
    }

    void loadAndBuild();

    return () => {
      cancelled = true;
      disposeInstancedMeshes(builtMeshes);
      setInstancedMeshes([]);
    };
  }, [placementGroups, invalidate]);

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

  return (
    <group name="outskirts-ring">
      {instancedMeshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
      <OutskirtsWindowGlows placements={placements} reducedMotion={reducedMotion} />
      {lightDecalBatch ? <primitive object={lightDecalBatch.mesh} /> : null}
    </group>
  );
}
