import { useEffect, useLayoutEffect, useMemo, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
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

const DOOR_GLOW_VERTEX_SHADER = /* glsl */ `
attribute float aIntensity;
attribute float aPhase;

varying vec2 vUv;
varying float vIntensity;
varying float vPhase;

void main() {
  vUv = uv;
  vIntensity = aIntensity;
  vPhase = aPhase;
  vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const DOOR_GLOW_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uFlickerEnabled;

varying vec2 vUv;
varying float vIntensity;
varying float vPhase;

void main() {
  vec2 centered = vUv * 2.0 - 1.0;
  float dist = length(centered);
  if (dist >= 1.0) discard;

  float radial = pow(1.0 - dist, 2.25);
  float core = exp(-dist * dist * 5.2) * 0.65;
  float shape = radial + core;

  float wave =
    sin(uTime * 2.9 + vPhase) * 0.06 +
    sin(uTime * 6.7 + vPhase * 1.73) * 0.035 +
    cos(uTime * 11.3 + vPhase * 0.61) * 0.02;
  float flicker = mix(1.0, clamp(1.0 + wave, 0.86, 1.14), uFlickerEnabled);

  float strength = shape * vIntensity * flicker;
  vec3 warmCore = mix(uColor, vec3(1.0, 0.82, 0.56), core * 0.45);
  gl_FragColor = vec4(warmCore * strength, clamp(strength, 0.0, 1.0));
}
`;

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
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    return plane;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(DOOR_GLOW_COLOR) },
          uTime: { value: 0 },
          uFlickerEnabled: { value: 1 },
        },
        vertexShader: DOOR_GLOW_VERTEX_SHADER,
        fragmentShader: DOOR_GLOW_FRAGMENT_SHADER,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [],
  );

  useEffect(() => {
    materialRef.current = material;
    return () => {
      materialRef.current = null;
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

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
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.uFlickerEnabled.value = reducedMotion ? 0 : 1;
    if (!reducedMotion) {
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  if (instances.length === 0) return null;

  return (
    <instancedMesh
      key={instances.length}
      ref={meshRef}
      name="door-glow-decals"
      args={[geometry, material, instances.length]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
    />
  );
}
