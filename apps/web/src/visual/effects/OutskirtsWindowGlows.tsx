import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fnv1a32, type OutskirtsPlacement } from "./outskirtsLayout";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials";

export interface OutskirtsWindowGlowsProps {
  readonly placements: readonly OutskirtsPlacement[];
  readonly reducedMotion?: boolean;
}

interface LocalWindowSpec {
  readonly localPos: readonly [number, number, number];
  readonly rotY: number;
  readonly width: number;
  readonly height: number;
}

interface ResolvedWindowGlow {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly rotationY: number;
  readonly width: number;
  readonly height: number;
  readonly phase: number;
  readonly speedA: number;
  readonly speedB: number;
}

export const OUTSKIRTS_WINDOW_GLOW_COLOR = "#ff8c3a";
export const OUTSKIRTS_WINDOW_GLOW_INTENSITY = 1.75;

/**
 * Local-space window positions aligned to the recessed openings in
 * tools/blender-outskirts/build_houses.py (Blender Z-up -> glTF Y-up: x=bx, y=bz, z=-by),
 * nudged slightly outward from the recessed shutter plane to prevent z-fighting.
 */
const HOUSE_WINDOW_SPECS: Readonly<Record<string, readonly LocalWindowSpec[]>> = {
  "outskirts_house_ruin_a.glb": [
    { localPos: [-0.98, 1.34, 1.24], rotY: 0, width: 0.34, height: 0.4 },
    { localPos: [1.62, 1.34, 0.0], rotY: Math.PI / 2, width: 0.35, height: 0.4 },
  ],
  "outskirts_house_ruin_b.glb": [
    { localPos: [0.6, 1.48, 1.36], rotY: 0, width: 0.38, height: 0.46 },
    { localPos: [1.29, 1.48, 0.44], rotY: Math.PI / 2, width: 0.32, height: 0.38 },
  ],
  "outskirts_house_ruin_c.glb": [
    { localPos: [-0.18, 0.68, 1.07], rotY: 0, width: 0.32, height: 0.34 },
  ],
};

const FALLBACK_HOUSE_WINDOWS: readonly LocalWindowSpec[] = [
  { localPos: [0.0, 1.25, 1.18], rotY: 0, width: 0.34, height: 0.4 },
];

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

/**
 * Pure helper computing world-space emissive window glow transforms for all ruined houses.
 */
export function computeHouseWindowGlows(
  placements: readonly OutskirtsPlacement[],
): readonly ResolvedWindowGlow[] {
  const resolved: ResolvedWindowGlow[] = [];

  for (const placement of placements) {
    if (placement.category !== "house") continue;
    const specs = HOUSE_WINDOW_SPECS[placement.modelFile] ?? FALLBACK_HOUSE_WINDOWS;
    const cosY = Math.cos(placement.rotationY);
    const sinY = Math.sin(placement.rotationY);
    const s = placement.scale;

    for (let idx = 0; idx < specs.length; idx++) {
      const spec = specs[idx];
      const lx = spec.localPos[0] * s;
      const ly = spec.localPos[1] * s;
      const lz = spec.localPos[2] * s;

      // Three.js Y-axis rotation: x' = x*cos + z*sin, z' = -x*sin + z*cos
      const wx = placement.position[0] + lx * cosY + lz * sinY;
      const wy = placement.position[1] + OUTSKIRTS_GROUND_Y + ly;
      const wz = placement.position[2] - lx * sinY + lz * cosY;

      const h = fnv1a32(`win:${placement.id}:${idx}`, 4099);
      const phase = ((h & 0xffff) / 0xffff) * Math.PI * 2;
      const speedA = 1.6 + (((h >>> 16) & 0xff) / 255) * 1.1;
      const speedB = 4.1 + (((h >>> 24) & 0xff) / 255) * 2.2;

      resolved.push({
        id: `${placement.id}:win:${idx}`,
        position: [wx, wy, wz],
        rotationY: placement.rotationY + spec.rotY,
        width: spec.width * s,
        height: spec.height * s,
        phase,
        speedA,
        speedB,
      });
    }
  }

  return resolved;
}

/**
 * Renders subtle warm ember window slits on ruined outskirts houses that softly
 * pulse like distant candlelight/hearths and engage selective Bloom.
 */
function WindowGlowMesh({
  glow,
  geometry,
  texture,
  onMaterialRef,
}: {
  readonly glow: ResolvedWindowGlow;
  readonly geometry: THREE.PlaneGeometry;
  readonly texture: THREE.CanvasTexture | null;
  readonly onMaterialRef: (el: THREE.MeshStandardMaterial | null) => void;
}) {
  return (
    <mesh
      name={`outskirts-window-glow-${glow.id}`}
      geometry={geometry}
      position={[glow.position[0], glow.position[1], glow.position[2]]}
      rotation={[0, glow.rotationY, 0]}
      scale={[glow.width, glow.height, 1]}
      castShadow={false}
      receiveShadow={false}
    >
      <meshStandardMaterial
        ref={onMaterialRef}
        color={OUTSKIRTS_WINDOW_GLOW_COLOR}
        emissive={OUTSKIRTS_WINDOW_GLOW_COLOR}
        emissiveIntensity={OUTSKIRTS_WINDOW_GLOW_INTENSITY}
        map={texture ?? undefined}
        emissiveMap={texture ?? undefined}
        transparent
        opacity={0.92}
        depthWrite={false}
        toneMapped={false}
        side={THREE.DoubleSide}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        roughness={0.4}
        metalness={0.0}
      />
    </mesh>
  );
}

export function OutskirtsWindowGlows({
  placements,
  reducedMotion = false,
}: OutskirtsWindowGlowsProps): React.JSX.Element {
  const glows = useMemo(() => computeHouseWindowGlows(placements), [placements]);
  const texture = useMemo(() => acquireWindowGlowTexture(), []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const materialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

  useEffect(
    () => () => {
      releaseWindowGlowTexture();
      geometry.dispose();
    },
    [geometry],
  );

  const accumRef = useRef(0);

  useFrame((state, delta) => {
    if (reducedMotion) return;
    accumRef.current += delta;
    if (accumRef.current < 1 / 30) return;
    accumRef.current = 0;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < glows.length; i++) {
      const mat = materialRefs.current[i];
      if (!mat) continue;
      const g = glows[i];
      const pulse =
        0.9 +
        0.1 * Math.sin(t * g.speedA + g.phase) +
        0.05 * Math.sin(t * g.speedB + g.phase * 1.73);
      mat.emissiveIntensity = OUTSKIRTS_WINDOW_GLOW_INTENSITY * pulse;
    }
  });

  return (
    <group name="outskirts-window-glows">
      {glows.map((glow, index) => (
        <WindowGlowMesh
          key={glow.id}
          glow={glow}
          geometry={geometry}
          texture={texture}
          onMaterialRef={(el) => {
            materialRefs.current[index] = el;
          }}
        />
      ))}
    </group>
  );
}
