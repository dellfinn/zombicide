import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { BoardBounds } from "../board";
import {
  DUST_FRAGMENT_SHADER,
  DUST_VERTEX_SHADER,
  FOG_LAYER_SPECS,
  GROUND_SIZE,
  VEIL_FRAGMENT_SHADER,
  WORLD_VERTEX_SHADER,
  createNoiseField,
  createOutskirtsGroundMaterial,
} from "./atmosphereShaders";
import { computeOutskirtsPlacements, type OutskirtsExclusionZone } from "./outskirtsLayout";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials";
import { OutskirtsQuarksVfx } from "./OutskirtsQuarksVfx";
import { OutskirtsRing } from "./OutskirtsRing";

export { FOG_LAYER_SPECS } from "./atmosphereShaders";

export function useReducedMotion() {
  const [media] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [reduce, setReduce] = useState(media.matches);
  useEffect(() => {
    const update = () => {
      setReduce(media.matches);
    };
    media.addEventListener("change", update);
    return () => {
      media.removeEventListener("change", update);
    };
  }, [media]);
  return reduce;
}

export function useShaderClock(reduced: boolean) {
  const clock = useThree((s) => s.clock);
  return useCallback(
    function (this: THREE.ShaderMaterial) {
      this.uniforms.time.value = reduced ? 0 : clock.elapsedTime;
    },
    [clock, reduced],
  );
}

function useAtmosphereResources(bounds: BoardBounds) {
  const invalidate = useThree((s) => s.invalidate);
  const dust = useMemo(
    () =>
      new THREE.BufferAttribute(
        Float32Array.from({ length: 3 * 165 }, (_, i) => (Math.sin(i * 147.22) * 45938.25) % 1),
        3,
      ),
    [],
  );
  const field = useMemo(() => createNoiseField(), []);
  useEffect(
    () => () => {
      field.dispose();
    },
    [field],
  );

  const groundMaterial = useMemo(
    () =>
      createOutskirtsGroundMaterial(bounds, () => {
        invalidate();
      }),
    [bounds, invalidate],
  );
  useEffect(
    () => () => {
      groundMaterial.map.dispose();
      groundMaterial.normalMap.dispose();
      groundMaterial.roughnessMap.dispose();
      groundMaterial.mat.dispose();
    },
    [groundMaterial],
  );

  return { dust, field, groundMaterial };
}

function AtmosphereFogAndDust(props: {
  readonly bounds: BoardBounds;
  readonly dust: THREE.BufferAttribute;
  readonly field: THREE.Data3DTexture;
  readonly reduced: boolean;
}) {
  const { bounds, dust, field, reduced } = props;
  const dustUniforms = useMemo(
    () => ({
      time: { value: 0 },
      halfBoard: { value: new THREE.Vector2(bounds.width / 2, bounds.depth / 2) },
      boardCenter: { value: new THREE.Vector2(bounds.center[0], bounds.center[2]) },
    }),
    [bounds.width, bounds.depth, bounds.center],
  );
  const fogLayers = useMemo(
    () =>
      FOG_LAYER_SPECS.map((layer) => ({
        key: layer.key,
        y: layer.y,
        uniforms: {
          time: { value: 0 },
          field: { value: field },
          halfBoard: { value: new THREE.Vector2(bounds.width / 2, bounds.depth / 2) },
          boardCenter: { value: new THREE.Vector2(bounds.center[0], bounds.center[2]) },
          layerSeed: { value: layer.seed },
          layerOpacity: { value: layer.opacity },
        },
      })),
    [field, bounds.width, bounds.depth, bounds.center],
  );

  const fogMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const dustMaterialRef = useRef<THREE.ShaderMaterial | null>(null);

  useFrame((state) => {
    const nextTime = reduced ? 0 : state.clock.elapsedTime;
    const fogMaterial = fogMaterialRef.current;
    if (fogMaterial !== null) {
      fogMaterial.uniforms.time.value = nextTime;
    }
    const dustMaterial = dustMaterialRef.current;
    if (dustMaterial !== null) {
      dustMaterial.uniforms.time.value = nextTime;
    }
  });

  return (
    <>
      {fogLayers.map((layer) => (
        <mesh
          key={layer.key}
          position={[bounds.center[0], layer.y, bounds.center[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={12}
        >
          <planeGeometry args={[bounds.width + 26, bounds.depth + 26]} />
          <shaderMaterial
            ref={fogMaterialRef}
            key={`${VEIL_FRAGMENT_SHADER}-${layer.key}`}
            transparent
            depthWrite={false}
            uniforms={layer.uniforms}
            vertexShader={WORLD_VERTEX_SHADER}
            fragmentShader={VEIL_FRAGMENT_SHADER}
          />
        </mesh>
      ))}
      <points frustumCulled={false}>
        <bufferGeometry>
          <primitive object={dust} attach="attributes-position" />
        </bufferGeometry>
        <shaderMaterial
          ref={dustMaterialRef}
          key={DUST_FRAGMENT_SHADER}
          transparent
          depthWrite={false}
          uniforms={dustUniforms}
          blending={THREE.AdditiveBlending}
          vertexShader={DUST_VERTEX_SHADER}
          fragmentShader={DUST_FRAGMENT_SHADER}
        />
      </points>
    </>
  );
}

export function Atmosphere({
  bounds,
  exclusionZones,
}: {
  readonly bounds: BoardBounds;
  readonly exclusionZones?: readonly OutskirtsExclusionZone[];
}) {
  const reduced = useReducedMotion();
  const { dust, field, groundMaterial } = useAtmosphereResources(bounds);
  const placements = useMemo(
    () => computeOutskirtsPlacements(bounds, 1337, exclusionZones),
    [bounds, exclusionZones],
  );

  return (
    <group name="twilight">
      <mesh
        position={[bounds.center[0], OUTSKIRTS_GROUND_Y, bounds.center[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={groundMaterial.mat}
      >
        <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
      </mesh>
      <AtmosphereFogAndDust bounds={bounds} dust={dust} field={field} reduced={reduced} />
      <OutskirtsQuarksVfx placements={placements} reducedMotion={reduced} />
      <OutskirtsRing
        bounds={bounds}
        placements={placements}
        exclusionZones={exclusionZones}
        reducedMotion={reduced}
      />
    </group>
  );
}
