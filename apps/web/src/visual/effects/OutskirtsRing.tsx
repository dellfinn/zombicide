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
import { OUTSKIRTS_GROUND_Y, applyOutskirtsThemeMaterials } from "./outskirtsMaterials";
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

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geometry: unknown = obj.geometry;
    if (geometry instanceof THREE.BufferGeometry) geometry.dispose();
    const material: unknown = obj.material;
    if (Array.isArray(material)) {
      for (const m of material) {
        if (m instanceof THREE.Material) m.dispose();
      }
    } else if (material instanceof THREE.Material) {
      material.dispose();
    }
  });
}

function cloneForPlacement(template: THREE.Group): THREE.Group {
  const cloned = template.clone(true);
  cloned.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const geometry: unknown = obj.geometry;
    if (geometry instanceof THREE.BufferGeometry) {
      obj.geometry = geometry.clone();
    }
    const material: unknown = obj.material;
    if (Array.isArray(material)) {
      const clonedList: THREE.Material[] = [];
      for (const m of material) {
        if (m instanceof THREE.Material) clonedList.push(m.clone());
      }
      obj.material = clonedList;
    } else if (material instanceof THREE.Material) {
      obj.material = material.clone();
    }
  });
  applyOutskirtsThemeMaterials(cloned);
  return cloned;
}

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

function OutskirtsAssetInstance({ placement }: { readonly placement: OutskirtsPlacement }) {
  const invalidate = useThree((state) => state.invalidate);
  const [instance, setInstance] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    let localClone: THREE.Group | null = null;

    async function load(): Promise<void> {
      const template = await loadOutskirtsGlb(placement.modelUrl);
      if (cancelled || !template) return;
      localClone = cloneForPlacement(template);
      setInstance(localClone);
      invalidate();
    }
    void load();

    return () => {
      cancelled = true;
      if (localClone) disposeObject3D(localClone);
      setInstance(null);
    };
  }, [placement.modelUrl, invalidate]);

  if (!instance) return null;

  return (
    <group
      name={`outskirts-${placement.id}`}
      position={[
        placement.position[0],
        placement.position[1] + OUTSKIRTS_GROUND_Y,
        placement.position[2],
      ]}
      rotation={[0, placement.rotationY, 0]}
      scale={placement.scale}
    >
      <primitive object={instance} />
    </group>
  );
}

export function OutskirtsRing({
  bounds,
  seed = 1337,
  placements: providedPlacements,
  exclusionZones,
  reducedMotion = false,
}: OutskirtsRingProps) {
  const placements = useMemo(
    () => providedPlacements ?? computeOutskirtsPlacements(bounds, seed, exclusionZones),
    [providedPlacements, bounds, seed, exclusionZones],
  );
  const lights = useMemo(() => extractOutskirtsLights(placements), [placements]);
  const lightRefs = useRef<Array<THREE.PointLight | null>>([]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const validation = validateOutskirtsPlacements(placements, bounds, { exclusionZones });
    if (!validation.ok) {
      console.error("[outskirts] Sobreposição ou invasão detectada em runtime:", validation);
    }
  }, [placements, bounds, exclusionZones]);

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < lights.length; i++) {
      const ref = lightRefs.current[i];
      if (!ref) continue;
      const phase = i * 2.17;
      const flicker =
        1.0 + 0.07 * Math.sin(t * 4.3 + phase) + 0.04 * Math.sin(t * 9.7 + phase * 1.9);
      ref.intensity = lights[i].intensity * flicker;
    }
  });

  return (
    <group name="outskirts-ring">
      {placements.map((placement) => (
        <OutskirtsAssetInstance key={placement.id} placement={placement} />
      ))}
      <OutskirtsWindowGlows placements={placements} reducedMotion={reducedMotion} />
      {lights.map((light, index) => (
        <pointLight
          key={light.id}
          ref={(el) => {
            lightRefs.current[index] = el;
          }}
          position={[light.position[0], light.position[1] + OUTSKIRTS_GROUND_Y, light.position[2]]}
          color={light.color}
          intensity={light.intensity}
          distance={light.distance}
          decay={1.6}
        />
      ))}
    </group>
  );
}
