import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { OutskirtsPlacement } from "./outskirtsLayout";
import {
  OUTSKIRTS_WINDOW_GLOW_COLOR,
  OUTSKIRTS_WINDOW_GLOW_INTENSITY,
  computeHouseWindowGlows,
  type ResolvedWindowGlow,
} from "./outskirtsInstancing";

export { OUTSKIRTS_WINDOW_GLOW_COLOR, OUTSKIRTS_WINDOW_GLOW_INTENSITY, computeHouseWindowGlows };

export interface OutskirtsWindowGlowsProps {
  readonly placements: readonly OutskirtsPlacement[];
  readonly reducedMotion?: boolean;
}

interface CachedGlowTexture {
  readonly texture: THREE.CanvasTexture;
  refCount: number;
}

let sharedWindowGlowTexture: CachedGlowTexture | null = null;

function buildWindowGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Warm hearth/candle glow filling the rectangular recessed glass pane smoothly
  const pad = size * 0.08;
  const inner = size - pad * 2;
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.58,
    size * 0.06,
    size * 0.5,
    size * 0.52,
    size * 0.58,
  );
  grad.addColorStop(0, "rgba(255, 240, 198, 0.96)");
  grad.addColorStop(0.55, "rgba(255, 178, 86, 0.88)");
  grad.addColorStop(1, "rgba(210, 92, 24, 0.55)");
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, inner, inner);

  // Subtle medieval wooden mullion cross so the glow reads as warm light through leaded panes
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
  ctx.fillRect(size * 0.47, 0, size * 0.06, size);
  ctx.fillRect(0, size * 0.48, size, size * 0.06);
  ctx.globalCompositeOperation = "source-over";

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function acquireWindowGlowTexture(): THREE.CanvasTexture | null {
  if (sharedWindowGlowTexture) {
    sharedWindowGlowTexture.refCount += 1;
    return sharedWindowGlowTexture.texture;
  }
  const tex = buildWindowGlowTexture();
  if (!tex) return null;
  sharedWindowGlowTexture = { texture: tex, refCount: 1 };
  return tex;
}

function releaseWindowGlowTexture(): void {
  if (!sharedWindowGlowTexture) return;
  sharedWindowGlowTexture.refCount -= 1;
  if (sharedWindowGlowTexture.refCount <= 0) {
    sharedWindowGlowTexture.texture.dispose();
    sharedWindowGlowTexture = null;
  }
}

const WINDOW_GLOW_VERTEX_SHADER = `
attribute float aPhase;
attribute float aSpeedA;
attribute float aSpeedB;
uniform float uTime;
varying vec2 vUv;
varying float vPulse;

void main() {
  vUv = uv;
  vPulse =
    0.9 +
    0.1 * sin(uTime * aSpeedA + aPhase) +
    0.05 * sin(uTime * aSpeedB + aPhase * 1.73);
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const WINDOW_GLOW_FRAGMENT_SHADER = `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uOpacity;
uniform sampler2D uMap;
uniform float uHasMap;
varying vec2 vUv;
varying float vPulse;

void main() {
  vec4 texel = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(1.0);
  float alpha = texel.a * uOpacity;
  if (alpha < 0.01) discard;
  vec3 rgb = uColor * texel.rgb * (uIntensity * vPulse);
  gl_FragColor = vec4(rgb, alpha);
}
`;

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_QUAT = new THREE.Quaternion();
const SCRATCH_SCALE = new THREE.Vector3();
const SCRATCH_MAT = new THREE.Matrix4();

interface WindowGlowBatch {
  readonly mesh: THREE.InstancedMesh;
  readonly geometry: THREE.PlaneGeometry;
  readonly material: THREE.ShaderMaterial;
  readonly uTime: THREE.IUniform<number>;
}

function createWindowGlowBatch(
  glows: readonly ResolvedWindowGlow[],
  texture: THREE.CanvasTexture | null,
): WindowGlowBatch | null {
  if (glows.length === 0) return null;

  const geometry = new THREE.PlaneGeometry(1, 1);
  const count = glows.length;
  const phases = new Float32Array(count);
  const speedsA = new Float32Array(count);
  const speedsB = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const g = glows[i];
    phases[i] = g.phase;
    speedsA[i] = g.speedA;
    speedsB[i] = g.speedB;
  }

  geometry.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
  geometry.setAttribute("aSpeedA", new THREE.InstancedBufferAttribute(speedsA, 1));
  geometry.setAttribute("aSpeedB", new THREE.InstancedBufferAttribute(speedsB, 1));

  const uTime: THREE.IUniform<number> = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uColor: { value: new THREE.Color(OUTSKIRTS_WINDOW_GLOW_COLOR) },
      uIntensity: { value: OUTSKIRTS_WINDOW_GLOW_INTENSITY },
      uOpacity: { value: 0.92 },
      uMap: { value: texture },
      uHasMap: { value: texture ? 1.0 : 0.0 },
    },
    vertexShader: WINDOW_GLOW_VERTEX_SHADER,
    fragmentShader: WINDOW_GLOW_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = "outskirts-window-glows-instanced";
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  for (let i = 0; i < count; i++) {
    const g = glows[i];
    SCRATCH_POS.set(g.position[0], g.position[1], g.position[2]);
    SCRATCH_QUAT.setFromAxisAngle(Y_AXIS, g.rotationY);
    SCRATCH_SCALE.set(g.width, g.height, 1);
    SCRATCH_MAT.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
    mesh.setMatrixAt(i, SCRATCH_MAT);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return { mesh, geometry, material, uTime };
}

/**
 * Renders subtle warm ember window slits on ruined outskirts houses in a single
 * instanced draw call that softly pulses like distant candlelight/hearths and
 * engages selective Bloom.
 */
export function OutskirtsWindowGlows({
  placements,
  reducedMotion = false,
}: OutskirtsWindowGlowsProps): React.JSX.Element {
  const glows = useMemo(() => computeHouseWindowGlows(placements), [placements]);
  const texture = useMemo(() => acquireWindowGlowTexture(), []);
  const batch = useMemo(() => createWindowGlowBatch(glows, texture), [glows, texture]);
  const uTimeRef = useRef<THREE.IUniform<number> | null>(null);

  useEffect(
    () => () => {
      releaseWindowGlowTexture();
    },
    [],
  );

  useEffect(() => {
    uTimeRef.current = batch ? batch.uTime : null;
    return () => {
      uTimeRef.current = null;
      if (!batch) return;
      batch.mesh.dispose();
      batch.geometry.dispose();
      batch.material.dispose();
    };
  }, [batch]);

  useFrame((state) => {
    if (reducedMotion || !uTimeRef.current) return;
    uTimeRef.current.value = state.clock.elapsedTime;
  });

  return (
    <group name="outskirts-window-glows">{batch ? <primitive object={batch.mesh} /> : null}</group>
  );
}
