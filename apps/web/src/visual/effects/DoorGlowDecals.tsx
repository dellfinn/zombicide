import { useEffect, useLayoutEffect, useMemo, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import {
  attribute,
  clamp,
  cos,
  exp,
  float,
  length,
  max,
  mix,
  pow,
  sin,
  uniform,
  uv,
  vec3,
} from "three/tsl";
import { DEFAULT_TILE_SIZE, TABLETOP_SURFACE_Y, getTileScaleRatio } from "./types";

export const DOOR_GLOW_COLOR = "#ff9340";
export const DOOR_GLOW_OPEN_INTENSITY = 1.05;
export const DOOR_GLOW_CLOSED_INTENSITY = 0.52;
export const DOOR_GLOW_LOCKED_INTENSITY = 0.42;
export const DOOR_GLOW_OPEN_RADIUS = 1.85;
export const DOOR_GLOW_CLOSED_RADIUS = 1.35;
export const DOOR_GLOW_SURFACE_Y = TABLETOP_SURFACE_Y + 0.018;

export interface DoorGlowPlacementInput {
  readonly doorId: string;
  readonly state: "open" | "closed" | "locked";
  readonly placement: {
    readonly position: readonly [number, number, number];
  };
}

export interface DoorGlowInstance {
  readonly doorId: string;
  readonly state: "open" | "closed" | "locked";
  readonly position: readonly [number, number, number];
  readonly radius: number;
  readonly intensity: number;
  readonly phase: number;
}

export interface DoorGlowDecalsProps {
  readonly doors: readonly DoorGlowPlacementInput[];
  readonly tileSize?: number;
  readonly reducedMotion?: boolean;
}

export interface DoorGlowMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly colorUniform: { value: THREE.Color };
  readonly timeUniform: { value: number };
  readonly flickerEnabledUniform: { value: number };
}

const FNV_OFFSET_BASIS = 2_166_136_261;
const FNV_PRIME = 16_777_619;
const TWO_PI = Math.PI * 2;

/**
 * Deterministic phase in [0, 2*PI) derived from the door identifier via FNV-1a 32-bit.
 */
export function computeDoorGlowPhase(doorId: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < doorId.length; i += 1) {
    hash ^= doorId.codePointAt(i) ?? 0;
    hash = Math.imul(hash, FNV_PRIME);
  }
  const normalized = (hash >>> 0) / 0x1_0000_0000;
  return normalized * TWO_PI;
}

/**
 * Pure helper mapping board door placements to GPU instanced glow decal descriptors.
 */
export function buildDoorGlowInstances(
  doors: readonly DoorGlowPlacementInput[],
  tileSize: number = DEFAULT_TILE_SIZE,
): readonly DoorGlowInstance[] {
  const safeTileSize = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
  const scaleRatio = getTileScaleRatio(safeTileSize);
  const instances: DoorGlowInstance[] = [];

  for (const door of doors) {
    const [x, , z] = door.placement.position;
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const isOpen = door.state === "open";
    const intensity = isOpen
      ? DOOR_GLOW_OPEN_INTENSITY
      : door.state === "locked"
        ? DOOR_GLOW_LOCKED_INTENSITY
        : DOOR_GLOW_CLOSED_INTENSITY;
    const radius = (isOpen ? DOOR_GLOW_OPEN_RADIUS : DOOR_GLOW_CLOSED_RADIUS) * scaleRatio;

    instances.push({
      doorId: door.doorId,
      state: door.state,
      position: [x, DOOR_GLOW_SURFACE_Y, z],
      radius,
      intensity,
      phase: computeDoorGlowPhase(door.doorId),
    });
  }

  return instances;
}

/**
 * Creates a WebGPU/WebGL2-compatible TSL MeshBasicNodeMaterial for instanced door glow halos.
 */
export function createDoorGlowMaterial(): DoorGlowMaterialHandles {
  const uColor = uniform(new THREE.Color(DOOR_GLOW_COLOR));
  const uTime = uniform(0);
  const uFlickerEnabled = uniform(1);
  const aIntensity = attribute("aIntensity", "float");
  const aPhase = attribute("aPhase", "float");

  const centered = uv().mul(2.0).sub(1.0);
  const dist = length(centered);
  const radial = pow(max(float(0.0), float(1.0).sub(dist)), 2.25);
  const core = exp(dist.mul(dist).mul(-5.2)).mul(0.65);
  const shape = radial.add(core);

  const wave = sin(uTime.mul(2.9).add(aPhase))
    .mul(0.06)
    .add(sin(uTime.mul(6.7).add(aPhase.mul(1.73))).mul(0.035))
    .add(cos(uTime.mul(11.3).add(aPhase.mul(0.61))).mul(0.02));
  const flicker = mix(float(1.0), clamp(float(1.0).add(wave), 0.86, 1.14), uFlickerEnabled);

  const strength = shape.mul(aIntensity).mul(flicker);
  const warmCore = mix(uColor, vec3(1.0, 0.82, 0.56), core.mul(0.45));

  const material = new MeshBasicNodeMaterial({
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: false,
  });
  material.colorNode = warmCore.mul(strength);
  material.opacityNode = clamp(strength, 0.0, 1.0);
  material.maskNode = dist.lessThan(float(1.0));

  return {
    material,
    colorUniform: uColor,
    timeUniform: uTime,
    flickerEnabledUniform: uFlickerEnabled,
  };
}

/**
 * Renders warm additive floor halos around all board doors in a single InstancedMesh,
 * replacing per-door PointLights to reduce PBR fragment cost while keeping every door lit.
 */
export function DoorGlowDecals({
  doors,
  tileSize = DEFAULT_TILE_SIZE,
  reducedMotion = false,
}: DoorGlowDecalsProps): JSX.Element | null {
  const instances = useMemo(() => buildDoorGlowInstances(doors, tileSize), [doors, tileSize]);
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const handlesRef = useRef<DoorGlowMaterialHandles | null>(null);

  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    return plane;
  }, []);

  const handles = useMemo(() => createDoorGlowMaterial(), []);

  useEffect(() => {
    handlesRef.current = handles;
    return () => {
      handlesRef.current = null;
      geometry.dispose();
      handles.material.dispose();
    };
  }, [geometry, handles]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    const count = instances.length;
    if (!mesh || count === 0) return;

    const intensities = new Float32Array(count);
    const phases = new Float32Array(count);
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    for (let i = 0; i < count; i += 1) {
      const item = instances[i];
      const diameter = item.radius * 2;
      position.set(item.position[0], item.position[1], item.position[2]);
      scale.set(diameter, 1, diameter);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
      intensities[i] = item.intensity;
      phases[i] = item.phase;
    }

    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    geometry.setAttribute("aIntensity", new THREE.InstancedBufferAttribute(intensities, 1));
    geometry.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
  }, [geometry, instances]);

  useFrame((state) => {
    const currentHandles = handlesRef.current;
    if (!currentHandles) return;
    currentHandles.flickerEnabledUniform.value = reducedMotion ? 0 : 1;
    if (!reducedMotion) {
      currentHandles.timeUniform.value = state.clock.elapsedTime;
    }
  });

  if (instances.length === 0) return null;

  return (
    <instancedMesh
      key={instances.length}
      ref={meshRef}
      name="door-glow-decals"
      args={[geometry, handles.material, instances.length]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
    />
  );
}
