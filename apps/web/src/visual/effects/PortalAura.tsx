import { Billboard } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { AdditiveBlending, BufferAttribute, Color, NormalBlending, type Texture } from "three";
import { useReducedMotion, useShaderClock } from "./Atmosphere";
import {
  PORTAL_QUAD_VERTEX,
  PORTAL_SEAL_FRAGMENT,
  PORTAL_SMOKE_FRAGMENT,
  PORTAL_SPARKS_FRAGMENT,
  PORTAL_SPARKS_VERTEX,
  getCachedSpawnSealTexture,
  loadSpawnSealTexture,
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

function usePortalSmokeUniforms(palette: SpawnSealPalette) {
  const smokeUniformsA = useMemo(
    () => ({
      time: { value: 0 },
      uPhase: { value: 0.0 },
      uSmokeBase: { value: new Color(palette.smokeBaseColor) },
      uSmokeTip: { value: new Color(palette.smokeTipColor) },
    }),
    [palette.smokeBaseColor, palette.smokeTipColor],
  );
  const smokeUniformsB = useMemo(
    () => ({
      time: { value: 0 },
      uPhase: { value: 3.7 },
      uSmokeBase: { value: new Color(palette.smokeBaseColor) },
      uSmokeTip: { value: new Color(palette.smokeTipColor) },
    }),
    [palette.smokeBaseColor, palette.smokeTipColor],
  );
  return { smokeUniformsA, smokeUniformsB };
}

function usePortalUniforms(
  sealMap: Texture | null,
  active: boolean,
  palette: SpawnSealPalette,
  metrics: SpawnSealMetrics,
) {
  const sealUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uSealMap: { value: sealMap },
      uHasMap: { value: sealMap ? 1 : 0 },
      uActive: { value: active ? 1 : 0 },
      uUseNative: { value: palette.useNativeSealColors ? 1 : 0 },
      uSealTint: { value: new Color(palette.sealTint) },
      uGlowColor: { value: new Color(palette.glowColor) },
    }),
    [sealMap, active, palette.useNativeSealColors, palette.sealTint, palette.glowColor],
  );
  const { smokeUniformsA, smokeUniformsB } = usePortalSmokeUniforms(palette);
  const sparksUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uRadiusMin: { value: metrics.sparkRadiusMin },
      uRadiusMax: { value: metrics.sparkRadiusMax },
      uRiseHeight: { value: metrics.sparkRiseHeight },
      uScaleFactor: { value: metrics.scaleFactor },
      uSparkCore: { value: new Color(palette.sparkCoreColor) },
      uSparkEdge: { value: new Color(palette.sparkEdgeColor) },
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
  return { sealUniforms, smokeUniformsA, smokeUniformsB, sparksUniforms };
}

function PortalSmokeBillboards(props: {
  readonly metrics: SpawnSealMetrics;
  readonly smokeUniformsA: ReturnType<typeof usePortalUniforms>["smokeUniformsA"];
  readonly smokeUniformsB: ReturnType<typeof usePortalUniforms>["smokeUniformsB"];
  readonly tick: ReturnType<typeof useShaderClock>;
}) {
  return (
    <>
      <Billboard position={[0, props.metrics.smokeCenterY, 0]}>
        <mesh renderOrder={8}>
          <planeGeometry args={[props.metrics.smokeWidth, props.metrics.smokeHeight]} />
          <shaderMaterial
            onBeforeRender={props.tick}
            uniforms={props.smokeUniformsA}
            vertexShader={PORTAL_QUAD_VERTEX}
            fragmentShader={PORTAL_SMOKE_FRAGMENT}
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </mesh>
      </Billboard>
      <Billboard position={[0, props.metrics.smokeCenterY * 1.06, 0]}>
        <mesh renderOrder={9}>
          <planeGeometry
            args={[props.metrics.smokeWidth * 0.84, props.metrics.smokeHeight * 0.92]}
          />
          <shaderMaterial
            onBeforeRender={props.tick}
            uniforms={props.smokeUniformsB}
            vertexShader={PORTAL_QUAD_VERTEX}
            fragmentShader={PORTAL_SMOKE_FRAGMENT}
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </mesh>
      </Billboard>
    </>
  );
}

function PortalActiveEffects(props: {
  readonly palette: SpawnSealPalette;
  readonly metrics: SpawnSealMetrics;
  readonly uniforms: ReturnType<typeof usePortalUniforms>;
  readonly sparks: BufferAttribute;
  readonly tick: ReturnType<typeof useShaderClock>;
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
      <PortalSmokeBillboards
        metrics={props.metrics}
        smokeUniformsA={props.uniforms.smokeUniformsA}
        smokeUniformsB={props.uniforms.smokeUniformsB}
        tick={props.tick}
      />
      <points frustumCulled={false} renderOrder={10}>
        <bufferGeometry>
          <primitive object={props.sparks} attach="attributes-position" />
        </bufferGeometry>
        <shaderMaterial
          onBeforeRender={props.tick}
          uniforms={props.uniforms.sparksUniforms}
          vertexShader={PORTAL_SPARKS_VERTEX}
          fragmentShader={PORTAL_SPARKS_FRAGMENT}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </points>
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
  const uniforms = usePortalUniforms(sealMap, active, palette, metrics);
  const sparks = useMemo(
    () => new BufferAttribute(generateSpawnSparkSeeds(SPAWN_SEAL_SPARK_COUNT), 3),
    [],
  );
  const tick = useShaderClock(!(animate && !reduced));

  return (
    <group name="portal-aura">
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, metrics.sealElevationY, 0]}
        renderOrder={6}
      >
        <planeGeometry args={[metrics.sealDiameter, metrics.sealDiameter]} />
        <shaderMaterial
          key={`${active ? "active" : "inactive"}-${sealMap ? "tex" : "proc"}`}
          onBeforeRender={tick}
          uniforms={uniforms.sealUniforms}
          vertexShader={PORTAL_QUAD_VERTEX}
          fragmentShader={PORTAL_SEAL_FRAGMENT}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
          blending={active ? AdditiveBlending : NormalBlending}
        />
      </mesh>
      {active && (
        <PortalActiveEffects
          palette={palette}
          metrics={metrics}
          uniforms={uniforms}
          sparks={sparks}
          tick={tick}
          enablePointLight={props.enablePointLight ?? false}
        />
      )}
    </group>
  );
}
