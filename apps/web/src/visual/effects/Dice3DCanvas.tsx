import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { cloneSkinnedGltfScene, loadGltfAsset, resolveAssetUrl } from "../assets";
import { createVigiliaWebGpuRenderer, resolveR3fCanvas } from "../renderer/webgpuRenderer";

function createDiceRenderer(defaultProps: { readonly canvas: HTMLCanvasElement | EventTarget }) {
  return createVigiliaWebGpuRenderer({
    canvas: resolveR3fCanvas(defaultProps.canvas),
    antialias: true,
    alpha: true,
    shadows: false,
  });
}

export const DIE_FACE_ROTATIONS: Readonly<Record<number, readonly [number, number, number]>> = {
  1: [0, 0, 0],
  2: [Math.PI / 2, 0, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0],
  5: [-Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
};

export function getDieTargetRotation(faceValue: number): readonly [number, number, number] {
  const clamped = Math.max(1, Math.min(6, Math.round(faceValue)));
  return DIE_FACE_ROTATIONS[clamped] ?? DIE_FACE_ROTATIONS[1];
}

interface RollingDieMeshProps {
  readonly value: number;
  readonly index: number;
  readonly total: number;
  readonly isHit: boolean;
  readonly animate: boolean;
  readonly durationSec: number;
  readonly skipSignal: number;
}

function useDieGltfModel(): THREE.Object3D | null {
  const invalidate = useThree((s) => s.invalidate);
  const [dieScene, setDieScene] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const gltf = await loadGltfAsset(resolveAssetUrl("pecas/dado.glb"));
        if (cancelled) return;
        const clone = cloneSkinnedGltfScene(gltf);
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        if (!box.isEmpty()) {
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const normScale = 0.9 / Math.max(size.x, size.y, size.z, 0.001);
          clone.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
          clone.scale.setScalar(normScale);
        }
        setDieScene(clone);
        invalidate();
      } catch {
        if (!cancelled) setDieScene(null);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [invalidate]);

  return dieScene;
}

function applyDieRollPose(
  group: THREE.Group,
  targetRot: readonly [number, number, number],
  xPos: number,
  index: number,
  t: number,
) {
  const easeOut = 1 - Math.pow(1 - t, 3);
  const extraTurns = (2 + (index % 2)) * Math.PI * 2;
  group.rotation.set(
    targetRot[0] + (1 - easeOut) * extraTurns,
    targetRot[1] + (1 - easeOut) * extraTurns * 0.75,
    targetRot[2] + (1 - easeOut) * Math.PI,
  );
  group.position.set(xPos, Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 0.45, 0);
}

function useDieAnimationFrame(
  groupRef: React.RefObject<THREE.Group | null>,
  value: number,
  index: number,
  xPos: number,
  animate: boolean,
  durationSec: number,
  skipSignal: number,
) {
  const invalidate = useThree((s) => s.invalidate);
  const elapsedRef = useRef(0);
  const targetRot = useMemo(() => getDieTargetRotation(value), [value]);

  useEffect(() => {
    if (Number.isFinite(value)) {
      elapsedRef.current = animate && skipSignal === 0 ? 0 : durationSec;
      invalidate();
    }
  }, [value, animate, durationSec, skipSignal, invalidate]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    if (!animate || skipSignal > 0 || elapsedRef.current >= durationSec) {
      group.rotation.set(targetRot[0], targetRot[1], targetRot[2]);
      group.position.set(xPos, 0, 0);
      return;
    }
    elapsedRef.current = Math.min(durationSec, elapsedRef.current + Math.min(delta, 0.05));
    applyDieRollPose(
      group,
      targetRot,
      xPos,
      index,
      elapsedRef.current / Math.max(0.05, durationSec),
    );
    invalidate();
  });
}

function RollingDieMesh(props: RollingDieMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const dieScene = useDieGltfModel();
  const xPos = (props.index - (props.total - 1) / 2) * 1.45;
  useDieAnimationFrame(
    groupRef,
    props.value,
    props.index,
    xPos,
    props.animate,
    props.durationSec,
    props.skipSignal,
  );

  return (
    <group ref={groupRef} position={[xPos, 0, 0]}>
      {dieScene ? (
        <primitive object={dieScene} />
      ) : (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.85, 0.85, 0.85]} />
          <meshStandardMaterial
            color={props.isHit ? "#d4a65a" : "#4a433e"}
            roughness={0.45}
            metalness={0.2}
          />
        </mesh>
      )}
    </group>
  );
}

class Dice3DBoundary extends Component<
  { readonly children: ReactNode; readonly fallback: ReactNode },
  { readonly failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface Dice3DCanvasProps {
  readonly rolls: readonly number[];
  readonly threshold: number;
  readonly animate: boolean;
  readonly durationMs: number;
  readonly skipSignal: number;
  readonly heightPx?: number;
  readonly fallback?: ReactNode;
}

const CANVAS_BASE_STYLE = {
  width: "100%",
  borderRadius: "7px",
  overflow: "hidden",
  background: "radial-gradient(circle at center, rgba(46,35,24,0.85), rgba(16,12,10,0.95))",
} as const;

export function Dice3DCanvas(props: Dice3DCanvasProps) {
  if (props.rolls.length === 0) return null;
  const heightPx = props.heightPx ?? 108;
  const visibleRolls = props.rolls
    .slice(0, 6)
    .map((value, slot) => ({ id: `die-${slot}-${value}`, value, slot }));
  const durationSec = Math.max(0.2, props.durationMs / 1000);

  return (
    <Dice3DBoundary fallback={props.fallback ?? null}>
      <div style={{ ...CANVAS_BASE_STYLE, height: `${heightPx}px` }} aria-hidden="true">
        <Canvas
          frameloop="demand"
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.5, 4.6], fov: 32 }}
          gl={createDiceRenderer}
        >
          <ambientLight intensity={1.1} />
          <directionalLight position={[3, 5, 5]} intensity={2.2} color="#fff1d6" />
          <directionalLight position={[-3, -2, 3]} intensity={0.9} color="#9ec2e6" />
          {visibleRolls.map((die) => (
            <RollingDieMesh
              key={die.id}
              value={die.value}
              index={die.slot}
              total={visibleRolls.length}
              isHit={die.value >= props.threshold}
              animate={props.animate}
              durationSec={durationSec}
              skipSignal={props.skipSignal}
            />
          ))}
        </Canvas>
      </div>
    </Dice3DBoundary>
  );
}
