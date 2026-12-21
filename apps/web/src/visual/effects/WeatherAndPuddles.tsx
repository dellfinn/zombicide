import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { BoardBounds } from "../board";
import { fnv1a32 } from "./outskirtsLayout";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials";
import {
  PUDDLE_MAX_COUNT,
  PUDDLE_MAX_RADIUS,
  PUDDLE_MIN_BOARD_CLEARANCE,
  PUDDLE_MIN_COUNT,
  PUDDLE_MIN_RADIUS,
  PUDDLE_Y_OFFSET,
  computePuddlePlacements,
  createPuddleMaterial,
  hashRange,
  type PuddlePlacement,
} from "./weatherPuddlesMath";

export {
  PUDDLE_MAX_COUNT,
  PUDDLE_MAX_RADIUS,
  PUDDLE_MIN_BOARD_CLEARANCE,
  PUDDLE_MIN_COUNT,
  PUDDLE_MIN_RADIUS,
  PUDDLE_Y_OFFSET,
  computePuddlePlacements,
  type PuddlePlacement,
};

export interface WeatherAndPuddlesProps {
  readonly bounds: BoardBounds;
  readonly seed?: number;
  readonly reducedMotion?: boolean;
}

interface RainDropState {
  x: number;
  y: number;
  z: number;
  speed: number;
  lengthScale: number;
}

interface RainExtent {
  readonly minX: number;
  readonly maxX: number;
  readonly spanX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly spanZ: number;
}

const RAIN_DROP_COUNT = 160;
const RAIN_TILT_RAD = (12 * Math.PI) / 180;
const RAIN_WIND_YAW = 0.35;
const RAIN_CEILING_Y = 13.5;
const RAIN_MARGIN = 6.0;

const NOOP_RAYCAST: THREE.Object3D["raycast"] = () => {};

function createRainDirection() {
  const sinT = Math.sin(RAIN_TILT_RAD);
  const cosT = Math.cos(RAIN_TILT_RAD);
  const dirX = sinT * Math.cos(RAIN_WIND_YAW);
  const dirY = -cosT;
  const dirZ = sinT * Math.sin(RAIN_WIND_YAW);
  const up = new THREE.Vector3(0, 1, 0);
  const fallVec = new THREE.Vector3(-dirX, -dirY, -dirZ).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(up, fallVec);
  return { dirX, dirY, dirZ, quat };
}

function buildRainDrops(
  bounds: BoardBounds,
  seed: number,
  rainExtent: RainExtent,
): RainDropState[] {
  const dropSeed = fnv1a32(`drizzle:${seed}:${bounds.cols}x${bounds.rows}`, seed);
  const drops: RainDropState[] = [];
  for (let i = 0; i < RAIN_DROP_COUNT; i++) {
    const k = `drop_${i}`;
    drops.push({
      x: hashRange(`${k}:x`, dropSeed, rainExtent.minX, rainExtent.maxX),
      y: hashRange(`${k}:y`, dropSeed, OUTSKIRTS_GROUND_Y, RAIN_CEILING_Y),
      z: hashRange(`${k}:z`, dropSeed, rainExtent.minZ, rainExtent.maxZ),
      speed: hashRange(`${k}:s`, dropSeed, 11.5, 15.8),
      lengthScale: hashRange(`${k}:l`, dropSeed, 0.75, 1.35),
    });
  }
  return drops;
}

function stepRainInstances(
  mesh: THREE.InstancedMesh,
  drops: readonly RainDropState[],
  rainDir: ReturnType<typeof createRainDirection>,
  rainExtent: RainExtent,
  dummy: THREE.Object3D,
  delta: number,
): void {
  const dt = Math.min(delta, 0.05);
  const heightSpan = RAIN_CEILING_Y - OUTSKIRTS_GROUND_Y;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    const step = d.speed * dt;
    d.x += rainDir.dirX * step;
    d.y += rainDir.dirY * step;
    d.z += rainDir.dirZ * step;
    if (d.y < OUTSKIRTS_GROUND_Y) d.y += heightSpan;
    if (d.x > rainExtent.maxX) d.x -= rainExtent.spanX;
    else if (d.x < rainExtent.minX) d.x += rainExtent.spanX;
    if (d.z > rainExtent.maxZ) d.z -= rainExtent.spanZ;
    else if (d.z < rainExtent.minZ) d.z += rainExtent.spanZ;
    dummy.position.set(d.x, d.y, d.z);
    dummy.quaternion.copy(rainDir.quat);
    dummy.scale.set(1, d.lengthScale, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function createWeatherResources() {
  const timeUniform = { value: 0 };
  return {
    timeUniform,
    puddleGeometry: new THREE.CircleGeometry(1, 36),
    puddleMaterial: createPuddleMaterial(timeUniform),
    rainGeometry: new THREE.CylinderGeometry(0.0045, 0.0085, 0.56, 4, 1, true),
    rainMaterial: new THREE.MeshBasicMaterial({
      color: "#9cb8d4",
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    dummy: new THREE.Object3D(),
    rainDir: createRainDirection(),
  };
}

function useWeatherSimulation(bounds: BoardBounds, seed: number, reducedMotion: boolean) {
  const rainMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const dropsRef = useRef<RainDropState[]>([]);
  const resources = useMemo(() => createWeatherResources(), []);
  const resourcesRef = useRef(resources);

  const rainExtent = useMemo<RainExtent>(() => {
    const minX = bounds.minX - RAIN_MARGIN;
    const maxX = bounds.maxX + RAIN_MARGIN;
    const minZ = bounds.minZ - RAIN_MARGIN;
    const maxZ = bounds.maxZ + RAIN_MARGIN;
    return { minX, maxX, spanX: maxX - minX, minZ, maxZ, spanZ: maxZ - minZ };
  }, [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ]);

  useEffect(() => {
    resourcesRef.current = resources;
    return () => {
      resources.puddleGeometry.dispose();
      resources.puddleMaterial.dispose();
      resources.rainGeometry.dispose();
      resources.rainMaterial.dispose();
    };
  }, [resources]);

  useEffect(() => {
    dropsRef.current = buildRainDrops(bounds, seed, rainExtent);
  }, [bounds, rainExtent, seed]);

  const weatherAccumRef = useRef(0);

  useFrame((state, delta) => {
    const current = resourcesRef.current;
    if (reducedMotion) {
      current.timeUniform.value = 0;
      return;
    }
    weatherAccumRef.current += delta;
    if (weatherAccumRef.current < 1 / 30) return;
    const stepDt = weatherAccumRef.current;
    weatherAccumRef.current = 0;
    current.timeUniform.value = state.clock.elapsedTime;
    if (rainMeshRef.current && dropsRef.current.length > 0) {
      stepRainInstances(
        rainMeshRef.current,
        dropsRef.current,
        current.rainDir,
        rainExtent,
        current.dummy,
        stepDt,
      );
    }
  });

  return { rainMeshRef, ...resources };
}

export function WeatherAndPuddles({
  bounds,
  seed = 2048,
  reducedMotion = false,
}: WeatherAndPuddlesProps) {
  const puddles = useMemo(() => computePuddlePlacements(bounds, seed), [bounds, seed]);
  const { rainMeshRef, puddleGeometry, puddleMaterial, rainGeometry, rainMaterial } =
    useWeatherSimulation(bounds, seed, reducedMotion);

  return (
    <group name="weather-and-puddles">
      <group name="reflective-puddles">
        {puddles.map((puddle) => (
          <mesh
            key={puddle.id}
            name={puddle.id}
            geometry={puddleGeometry}
            material={puddleMaterial}
            position={[puddle.position[0], puddle.position[1], puddle.position[2]]}
            rotation={[-Math.PI / 2, 0, puddle.rotationY]}
            scale={[puddle.radius, puddle.radius * puddle.aspectRatio, 1]}
            receiveShadow
            renderOrder={4}
            raycast={NOOP_RAYCAST}
          />
        ))}
      </group>
      {!reducedMotion && (
        <instancedMesh
          ref={rainMeshRef}
          name="diagonal-drizzle"
          args={[rainGeometry, rainMaterial, RAIN_DROP_COUNT]}
          frustumCulled={false}
          renderOrder={16}
          raycast={NOOP_RAYCAST}
        />
      )}
    </group>
  );
}
