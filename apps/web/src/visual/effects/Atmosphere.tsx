import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { BoardBounds } from "../board";
import {
  FOG_LAYER_SPECS,
  GROUND_SIZE,
  createDustBillboardBatch,
  createFogVeilMaterial,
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
    function (this: { uniforms: { time: { value: number } } }) {
      this.uniforms.time.value = reduced ? 0 : clock.elapsedTime;
    },
    [clock, reduced],
  );
}

function useAtmosphereResources(bounds: BoardBounds) {
  const invalidate = useThree((s) => s.invalidate);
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

  return { field, groundMaterial };
}

function AtmosphereFogAndDust(props: {
  readonly bounds: BoardBounds;
  readonly field: ReturnType<typeof createNoiseField>;
  readonly reduced: boolean;
}) {
  const { bounds, field, reduced } = props;

  const fogLayers = useMemo(
    () =>
      FOG_LAYER_SPECS.map((layer) => {
        const handle = createFogVeilMaterial(field, bounds, layer.seed, layer.opacity);
        return {
          key: layer.key,
          y: layer.y,
          material: handle.material,
          setTime: handle.setTime,
        };
      }),
    [field, bounds],
  );

  const dustBatch = useMemo(() => createDustBillboardBatch(bounds), [bounds]);

  const fogSettersRef = useRef<readonly ((t: number) => void)[]>([]);
  const dustSetterRef = useRef<((t: number) => void) | null>(null);

  useEffect(() => {
    fogSettersRef.current = fogLayers.map((layer) => layer.setTime);
    return () => {
      fogSettersRef.current = [];
      for (const layer of fogLayers) {
        layer.material.dispose();
      }
    };
  }, [fogLayers]);

  useEffect(() => {
    dustSetterRef.current = dustBatch.setTime;
    return () => {
      dustSetterRef.current = null;
      dustBatch.mesh.dispose();
      dustBatch.geometry.dispose();
      dustBatch.material.dispose();
    };
  }, [dustBatch]);

  useFrame((state) => {
    const nextTime = reduced ? 0 : state.clock.elapsedTime;
    for (const setTime of fogSettersRef.current) {
      setTime(nextTime);
    }
    if (dustSetterRef.current !== null) {
      dustSetterRef.current(nextTime);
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
          material={layer.material}
        >
          <planeGeometry args={[bounds.width + 26, bounds.depth + 26]} />
        </mesh>
      ))}
      <primitive object={dustBatch.mesh} />
    </>
  );
}

export const Atmosphere = memo(function Atmosphere({
  bounds,
  exclusionZones,
  isSceneReady = true,
}: {
  readonly bounds: BoardBounds;
  readonly exclusionZones?: readonly OutskirtsExclusionZone[];
  readonly isSceneReady?: boolean;
}) {
  const reduced = useReducedMotion();
  const { field, groundMaterial } = useAtmosphereResources(bounds);
  const placements = useMemo(
    () => computeOutskirtsPlacements(bounds, 1337, exclusionZones),
    [bounds, exclusionZones],
  );
  const [ambientEffectsReady, setAmbientEffectsReady] = useState(isSceneReady);

  useEffect(() => {
    if (!isSceneReady || ambientEffectsReady) return () => {};
    const timerId = window.setTimeout(() => {
      setAmbientEffectsReady(true);
    }, 60);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [isSceneReady, ambientEffectsReady]);

  const showAmbientEffects = isSceneReady && ambientEffectsReady;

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
      {showAmbientEffects ? (
        <>
          <AtmosphereFogAndDust bounds={bounds} field={field} reduced={reduced} />
          <OutskirtsQuarksVfx placements={placements} reducedMotion={reduced} />
        </>
      ) : null}
      <OutskirtsRing
        bounds={bounds}
        placements={placements}
        exclusionZones={exclusionZones}
        reducedMotion={reduced}
        isSceneReady={showAmbientEffects}
      />
    </group>
  );
});
