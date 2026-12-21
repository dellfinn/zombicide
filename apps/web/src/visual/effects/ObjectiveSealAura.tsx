import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { AdditiveBlending, BufferAttribute, Color, NormalBlending, type Texture } from "three";
import { useReducedMotion, useShaderClock } from "./Atmosphere";
import {
  OBJECTIVE_SEAL_SPARK_COUNT,
  computeObjectiveSealMetrics,
  generateObjectiveSparkSeeds,
  getObjectiveSealPalette,
  type ObjectiveSealKind,
  type ObjectiveSealMetrics,
  type ObjectiveSealPalette,
} from "./objectiveSealConfig";
import {
  OBJECTIVE_SEAL_FRAGMENT,
  OBJECTIVE_SEAL_QUAD_VERTEX,
  OBJECTIVE_SEAL_SPARKS_FRAGMENT,
  OBJECTIVE_SEAL_SPARKS_VERTEX,
  cachedSealTextures,
  loadObjectiveSealTexture,
  resolvePublicAssetUrl,
} from "./objectiveSealShaders";
import { DEFAULT_TILE_SIZE } from "./types";

export interface ObjectiveSealAuraProps {
  readonly kind: ObjectiveSealKind;
  readonly active?: boolean;
  readonly highlighted?: boolean;
  readonly tileSize?: number;
  readonly zoneBounds?: { readonly width: number; readonly depth: number };
  readonly diameterScale?: number;
  readonly enablePointLight?: boolean;
  readonly animate?: boolean;
}

function useObjectiveSealTexture(textureUrl: string): Texture | null {
  const invalidate = useThree((s) => s.invalidate);
  const resolvedUrl = resolvePublicAssetUrl(textureUrl);
  const [loaded, setLoaded] = useState<{ readonly url: string; readonly texture: Texture | null }>({
    url: resolvedUrl,
    texture: null,
  });
  const cached = cachedSealTextures.get(resolvedUrl);

  useEffect(() => {
    if (cachedSealTextures.has(resolvedUrl)) return () => {};
    let alive = true;
    async function load() {
      const tex = await loadObjectiveSealTexture(textureUrl);
      if (alive && tex) {
        setLoaded({ url: resolvedUrl, texture: tex });
        invalidate();
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [textureUrl, resolvedUrl, invalidate]);

  return cached ?? (loaded.url === resolvedUrl ? loaded.texture : null);
}

function useObjectiveSealUniforms(
  sealMap: Texture | null,
  active: boolean,
  highlighted: boolean,
  palette: ObjectiveSealPalette,
  metrics: ObjectiveSealMetrics,
) {
  const sealUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uSealMap: { value: sealMap },
      uHasMap: { value: sealMap ? 1 : 0 },
      uActive: { value: active ? 1 : 0 },
      uUseNative: { value: palette.useNativeSealColors ? 1 : 0 },
      uHighlight: { value: highlighted ? 1 : 0 },
      uSealTint: { value: new Color(palette.sealTint) },
      uGlowColor: { value: new Color(palette.glowColor) },
    }),
    [
      sealMap,
      active,
      highlighted,
      palette.useNativeSealColors,
      palette.sealTint,
      palette.glowColor,
    ],
  );
  const sparksUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uRadiusMin: { value: metrics.sparkRadiusMin },
      uRadiusMax: { value: metrics.sparkRadiusMax },
      uRiseHeight: { value: metrics.sparkRiseHeight },
      uScaleFactor: { value: metrics.scaleFactor },
      uHighlight: { value: highlighted ? 1 : 0 },
      uSparkCore: { value: new Color(palette.sparkCoreColor) },
      uSparkEdge: { value: new Color(palette.sparkEdgeColor) },
    }),
    [
      metrics.sparkRadiusMin,
      metrics.sparkRadiusMax,
      metrics.sparkRiseHeight,
      metrics.scaleFactor,
      highlighted,
      palette.sparkCoreColor,
      palette.sparkEdgeColor,
    ],
  );
  return { sealUniforms, sparksUniforms };
}

function ObjectiveSealActiveSparks(props: {
  readonly enablePointLight: boolean;
  readonly highlighted: boolean;
  readonly palette: ObjectiveSealPalette;
  readonly metrics: ObjectiveSealMetrics;
  readonly sparks: BufferAttribute;
  readonly sparksUniforms: ReturnType<typeof useObjectiveSealUniforms>["sparksUniforms"];
  readonly tick: ReturnType<typeof useShaderClock>;
}) {
  return (
    <>
      {props.enablePointLight && props.palette.lightIntensity > 0 && (
        <pointLight
          position={[0, props.metrics.lightHeight, 0]}
          color={props.palette.lightColor}
          intensity={props.palette.lightIntensity * (props.highlighted ? 1.38 : 1)}
          distance={props.metrics.lightDistance}
          decay={2}
        />
      )}
      <points frustumCulled={false} renderOrder={9}>
        <bufferGeometry>
          <primitive object={props.sparks} attach="attributes-position" />
        </bufferGeometry>
        <shaderMaterial
          onBeforeRender={props.tick}
          uniforms={props.sparksUniforms}
          vertexShader={OBJECTIVE_SEAL_SPARKS_VERTEX}
          fragmentShader={OBJECTIVE_SEAL_SPARKS_FRAGMENT}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </points>
    </>
  );
}

export function ObjectiveSealAura({
  kind,
  active = true,
  highlighted = false,
  tileSize = DEFAULT_TILE_SIZE,
  zoneBounds,
  diameterScale = 1,
  enablePointLight = false,
  animate = true,
}: ObjectiveSealAuraProps) {
  const invalidate = useThree((s) => s.invalidate);
  const reduced = useReducedMotion();
  const palette = useMemo(() => getObjectiveSealPalette(kind, active), [kind, active]);
  const metrics = useMemo(
    () => computeObjectiveSealMetrics(tileSize, zoneBounds, diameterScale),
    [tileSize, zoneBounds, diameterScale],
  );
  const sealMap = useObjectiveSealTexture(palette.textureUrl);
  const { sealUniforms, sparksUniforms } = useObjectiveSealUniforms(
    sealMap,
    active,
    highlighted,
    palette,
    metrics,
  );
  const sparks = useMemo(
    () => new BufferAttribute(generateObjectiveSparkSeeds(OBJECTIVE_SEAL_SPARK_COUNT), 3),
    [],
  );
  const tick = useShaderClock(!(animate && !reduced));

  useEffect(() => {
    invalidate();
  });

  return (
    <group name={`objective-seal-aura-${kind}`}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, metrics.sealElevationY, 0]}
        renderOrder={6}
      >
        <planeGeometry args={[metrics.sealDiameter, metrics.sealDiameter]} />
        <shaderMaterial
          key={`${kind}-${active ? "active" : "inactive"}-${sealMap ? "tex" : "proc"}`}
          onBeforeRender={tick}
          uniforms={sealUniforms}
          vertexShader={OBJECTIVE_SEAL_QUAD_VERTEX}
          fragmentShader={OBJECTIVE_SEAL_FRAGMENT}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
          blending={active ? AdditiveBlending : NormalBlending}
        />
      </mesh>
      {active && (
        <ObjectiveSealActiveSparks
          enablePointLight={enablePointLight}
          highlighted={highlighted}
          palette={palette}
          metrics={metrics}
          sparks={sparks}
          sparksUniforms={sparksUniforms}
          tick={tick}
        />
      )}
    </group>
  );
}
