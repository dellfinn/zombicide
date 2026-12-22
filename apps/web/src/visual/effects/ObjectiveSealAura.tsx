import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { InstancedBufferAttribute, PlaneGeometry, type Texture } from "three";
import { useReducedMotion } from "./Atmosphere";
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
  cachedSealTextures,
  createObjectiveSealMaterial,
  createObjectiveSparksMaterial,
  loadObjectiveSealTexture,
  resolvePublicAssetUrl,
  type ObjectiveSealMaterialHandles,
  type ObjectiveSparksMaterialHandles,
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

function useObjectiveSealMaterials(
  sealMap: Texture | null,
  active: boolean,
  highlighted: boolean,
  palette: ObjectiveSealPalette,
  metrics: ObjectiveSealMetrics,
): {
  readonly seal: ObjectiveSealMaterialHandles;
  readonly sparks: ObjectiveSparksMaterialHandles;
} {
  const seal = useMemo(
    () =>
      createObjectiveSealMaterial({
        sealMap,
        active,
        useNative: palette.useNativeSealColors,
        highlighted,
        sealTint: palette.sealTint,
        glowColor: palette.glowColor,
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

  const sparks = useMemo(
    () =>
      createObjectiveSparksMaterial({
        radiusMin: metrics.sparkRadiusMin,
        radiusMax: metrics.sparkRadiusMax,
        riseHeight: metrics.sparkRiseHeight,
        scaleFactor: metrics.scaleFactor,
        highlighted,
        sparkCoreColor: palette.sparkCoreColor,
        sparkEdgeColor: palette.sparkEdgeColor,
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

  useEffect(
    () => () => {
      seal.material.dispose();
    },
    [seal],
  );
  useEffect(
    () => () => {
      sparks.material.dispose();
    },
    [sparks],
  );

  return { seal, sparks };
}

function ObjectiveSealActiveSparks(props: {
  readonly enablePointLight: boolean;
  readonly highlighted: boolean;
  readonly palette: ObjectiveSealPalette;
  readonly metrics: ObjectiveSealMetrics;
  readonly sparkGeometry: PlaneGeometry;
  readonly sparks: ObjectiveSparksMaterialHandles;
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
      <instancedMesh
        args={[props.sparkGeometry, props.sparks.material, OBJECTIVE_SEAL_SPARK_COUNT]}
        frustumCulled={false}
        renderOrder={9}
        raycast={() => {}}
      />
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
  const { seal, sparks } = useObjectiveSealMaterials(
    sealMap,
    active,
    highlighted,
    palette,
    metrics,
  );

  const sparkGeometry = useMemo(() => {
    const geom = new PlaneGeometry(1, 1);
    const seeds = generateObjectiveSparkSeeds(OBJECTIVE_SEAL_SPARK_COUNT);
    geom.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 3));
    return geom;
  }, []);

  useEffect(
    () => () => {
      sparkGeometry.dispose();
    },
    [sparkGeometry],
  );

  useEffect(() => {
    invalidate();
  });

  const isAnimated = animate && !reduced;
  useFrame((state) => {
    const elapsed = isAnimated ? state.clock.elapsedTime : 0;
    const highlightValue = highlighted ? 1 : 0;
    seal.timeUniform.value = elapsed;
    seal.highlightUniform.value = highlightValue;
    if (active) {
      sparks.timeUniform.value = elapsed;
      sparks.highlightUniform.value = highlightValue;
    }
  });

  return (
    <group name={`objective-seal-aura-${kind}`}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, metrics.sealElevationY, 0]}
        renderOrder={6}
        material={seal.material}
      >
        <planeGeometry args={[metrics.sealDiameter, metrics.sealDiameter]} />
      </mesh>
      {active && (
        <ObjectiveSealActiveSparks
          enablePointLight={enablePointLight}
          highlighted={highlighted}
          palette={palette}
          metrics={metrics}
          sparkGeometry={sparkGeometry}
          sparks={sparks}
        />
      )}
    </group>
  );
}
