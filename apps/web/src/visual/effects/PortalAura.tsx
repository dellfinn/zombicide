import { Billboard } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { InstancedBufferAttribute, PlaneGeometry, type Texture } from "three";
import { useReducedMotion } from "./Atmosphere";
import {
  createPortalSealMaterial,
  createPortalSmokeMaterial,
  createPortalSparksMaterial,
  getCachedSpawnSealTexture,
  loadSpawnSealTexture,
  type PortalSealMaterialHandles,
  type PortalSmokeMaterialHandles,
  type PortalSparksMaterialHandles,
} from "./portalAuraShaders";
import {
  SPAWN_SEAL_SPARK_COUNT,
  computeSpawnSealMetrics,
  generateSpawnSparkSeeds,
  getSpawnSealPalette,
  type SpawnMarkerColor,
  type SpawnSealMetrics,
  type SpawnSealPalette,
} from "./spawnSealConfig";
import { DEFAULT_TILE_SIZE, type SpawnZoneVariant } from "./types";

export interface PortalAuraProps {
  readonly purple?: boolean;
  readonly variant?: SpawnZoneVariant;
  readonly color?: SpawnMarkerColor;
  readonly active?: boolean;
  readonly tileSize?: number;
  readonly zoneBounds?: { readonly width: number; readonly depth: number };
  readonly animate?: boolean;
  readonly enablePointLight?: boolean;
}

function useSpawnSealTexture(): Texture | null {
  const invalidate = useThree((s) => s.invalidate);
  const [sealMap, setSealMap] = useState<Texture | null>(() => getCachedSpawnSealTexture());

  useEffect(() => {
    if (sealMap) return () => {};
    let alive = true;
    async function load() {
      const tex = await loadSpawnSealTexture();
      if (alive && tex) {
        setSealMap(tex);
        invalidate();
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [sealMap, invalidate]);

  return sealMap;
}

function usePortalMaterials(
  sealMap: Texture | null,
  active: boolean,
  palette: SpawnSealPalette,
  metrics: SpawnSealMetrics,
): {
  readonly seal: PortalSealMaterialHandles;
  readonly smokeA: PortalSmokeMaterialHandles;
  readonly smokeB: PortalSmokeMaterialHandles;
  readonly sparks: PortalSparksMaterialHandles;
} {
  const seal = useMemo(
    () =>
      createPortalSealMaterial({
        sealMap,
        active,
        useNative: palette.useNativeSealColors,
        sealTint: palette.sealTint,
        glowColor: palette.glowColor,
      }),
    [sealMap, active, palette.useNativeSealColors, palette.sealTint, palette.glowColor],
  );

  const smokeA = useMemo(
    () =>
      createPortalSmokeMaterial({
        phase: 0.0,
        smokeBaseColor: palette.smokeBaseColor,
        smokeTipColor: palette.smokeTipColor,
      }),
    [palette.smokeBaseColor, palette.smokeTipColor],
  );

  const smokeB = useMemo(
    () =>
      createPortalSmokeMaterial({
        phase: 3.7,
        smokeBaseColor: palette.smokeBaseColor,
        smokeTipColor: palette.smokeTipColor,
      }),
    [palette.smokeBaseColor, palette.smokeTipColor],
  );

  const sparks = useMemo(
    () =>
      createPortalSparksMaterial({
        radiusMin: metrics.sparkRadiusMin,
        radiusMax: metrics.sparkRadiusMax,
        riseHeight: metrics.sparkRiseHeight,
        scaleFactor: metrics.scaleFactor,
        sparkCoreColor: palette.sparkCoreColor,
        sparkEdgeColor: palette.sparkEdgeColor,
      }),
    [
      metrics.sparkRadiusMin,
      metrics.sparkRadiusMax,
      metrics.sparkRiseHeight,
      metrics.scaleFactor,
      palette.sparkCoreColor,
      palette.sparkEdgeColor,
    ],
  );

  useEffect(
    () => () => {
      seal.material.dispose();
    },
    [seal],
  );
  useEffect(
    () => () => {
      smokeA.material.dispose();
    },
    [smokeA],
  );
  useEffect(
    () => () => {
      smokeB.material.dispose();
    },
    [smokeB],
  );
  useEffect(
    () => () => {
      sparks.material.dispose();
    },
    [sparks],
  );

  return { seal, smokeA, smokeB, sparks };
}

function PortalSmokeBillboards(props: {
  readonly metrics: SpawnSealMetrics;
  readonly smokeA: PortalSmokeMaterialHandles;
  readonly smokeB: PortalSmokeMaterialHandles;
}) {
  return (
    <>
      <Billboard position={[0, props.metrics.smokeCenterY, 0]}>
        <mesh renderOrder={8} material={props.smokeA.material}>
          <planeGeometry args={[props.metrics.smokeWidth, props.metrics.smokeHeight]} />
        </mesh>
      </Billboard>
      <Billboard position={[0, props.metrics.smokeCenterY * 1.06, 0]}>
        <mesh renderOrder={9} material={props.smokeB.material}>
          <planeGeometry
            args={[props.metrics.smokeWidth * 0.84, props.metrics.smokeHeight * 0.92]}
          />
        </mesh>
      </Billboard>
    </>
  );
}

function PortalActiveEffects(props: {
  readonly palette: SpawnSealPalette;
  readonly metrics: SpawnSealMetrics;
  readonly smokeA: PortalSmokeMaterialHandles;
  readonly smokeB: PortalSmokeMaterialHandles;
  readonly sparks: PortalSparksMaterialHandles;
  readonly sparkGeometry: PlaneGeometry;
  readonly enablePointLight: boolean;
}) {
  return (
    <>
      {props.enablePointLight && (
        <pointLight
          position={[0, props.metrics.lightHeight, 0]}
          color={props.palette.lightColor}
          intensity={props.palette.lightIntensity}
          distance={props.metrics.lightDistance}
          decay={2}
        />
      )}
      <PortalSmokeBillboards metrics={props.metrics} smokeA={props.smokeA} smokeB={props.smokeB} />
      <instancedMesh
        args={[props.sparkGeometry, props.sparks.material, SPAWN_SEAL_SPARK_COUNT]}
        frustumCulled={false}
        renderOrder={10}
        raycast={() => {}}
      />
    </>
  );
}

export function PortalAura(props: PortalAuraProps) {
  const { purple = false, variant, color = "red", active = true, zoneBounds } = props;
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const animate = props.animate ?? true;
  const reduced = useReducedMotion();
  const resolvedVariant: SpawnZoneVariant = variant ?? (purple ? "necromancer" : "standard");
  const palette = useMemo(
    () => getSpawnSealPalette(resolvedVariant, color, active),
    [resolvedVariant, color, active],
  );
  const metrics = useMemo(
    () => computeSpawnSealMetrics(tileSize, zoneBounds),
    [tileSize, zoneBounds],
  );
  const sealMap = useSpawnSealTexture();
  const materials = usePortalMaterials(sealMap, active, palette, metrics);

  const sparkGeometry = useMemo(() => {
    const geom = new PlaneGeometry(1, 1);
    const seeds = generateSpawnSparkSeeds(SPAWN_SEAL_SPARK_COUNT);
    geom.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 3));
    return geom;
  }, []);

  useEffect(
    () => () => {
      sparkGeometry.dispose();
    },
    [sparkGeometry],
  );

  const isAnimated = animate && !reduced;
  useFrame((state) => {
    const elapsed = isAnimated ? state.clock.elapsedTime : 0;
    materials.seal.timeUniform.value = elapsed;
    if (active) {
      materials.smokeA.timeUniform.value = elapsed;
      materials.smokeB.timeUniform.value = elapsed;
      materials.sparks.timeUniform.value = elapsed;
    }
  });

  return (
    <group name="portal-aura">
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, metrics.sealElevationY, 0]}
        renderOrder={6}
        material={materials.seal.material}
      >
        <planeGeometry args={[metrics.sealDiameter, metrics.sealDiameter]} />
      </mesh>
      {active && (
        <PortalActiveEffects
          palette={palette}
          metrics={metrics}
          smokeA={materials.smokeA}
          smokeB={materials.smokeB}
          sparks={materials.sparks}
          sparkGeometry={sparkGeometry}
          enablePointLight={props.enablePointLight ?? false}
        />
      )}
    </group>
  );
}
