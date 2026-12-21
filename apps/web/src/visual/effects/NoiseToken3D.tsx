import { Html } from "../HtmlOverlay";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { getPieceAsset } from "../assets";
import { GltfPieceModel } from "./GltfPieceModel";
import { computeMarkerOffset } from "./positioning";
import { getOrCreateStandardMaterial, useEffectsResourcePool } from "./resources";
import { getNoiseTokenVisualState } from "./stateMapping";
import { FLAT_TOKEN_BASE_Y, FLAT_TOKEN_HEIGHT, type NoiseToken3DProps } from "./types";

function NoiseTokenBadge({
  count,
  badgeText,
  accentColor,
}: {
  readonly count: number;
  readonly badgeText: string;
  readonly accentColor: string;
}) {
  return (
    <Html position={[0, 0.32, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        aria-label={`Ruído: ${count}`}
        style={{
          minWidth: "22px",
          height: "22px",
          padding: "0 6px",
          borderRadius: "999px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(22, 16, 12, 0.92)",
          border: `1.5px solid ${accentColor}`,
          color: "#fdf3de",
          fontSize: "11px",
          fontWeight: 800,
          boxShadow: "0 2px 6px rgba(0, 0, 0, 0.5)",
        }}
      >
        {badgeText}
      </div>
    </Html>
  );
}

function NoiseProceduralFallback({
  baseColor,
  ringColor,
  emissiveIntensity,
}: {
  readonly baseColor: string;
  readonly ringColor: string;
  readonly emissiveIntensity: number;
}) {
  const pool = useEffectsResourcePool();
  const baseMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: baseColor,
        roughness: 0.72,
        metalness: 0.35,
        polygonOffset: true,
      }),
    [pool, baseColor],
  );
  const ringMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: ringColor,
        emissive: ringColor,
        emissiveIntensity,
        roughness: 0.38,
        metalness: 0.55,
      }),
    [pool, ringColor, emissiveIntensity],
  );
  return (
    <group>
      <mesh
        geometry={pool.geometries.noiseDisc}
        material={baseMaterial}
        position={[0, FLAT_TOKEN_HEIGHT / 2, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.noiseWaveOuter}
        material={ringMaterial}
        position={[0, FLAT_TOKEN_HEIGHT + 0.012, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
    </group>
  );
}

export function NoiseToken3D(props: NoiseToken3DProps) {
  const { zone, count, offsetOptions, onSelect } = props;
  const slot = props.slot ?? "southeast";
  const showZero = props.showZero ?? false;
  const showBadge = props.showBadge ?? true;

  const invalidate = useThree((store) => store.invalidate);
  const visual = useMemo(() => getNoiseTokenVisualState(count), [count]);
  const noiseAsset = useMemo(() => getPieceAsset("barulho"), []);
  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        ...offsetOptions,
        elevationY: offsetOptions?.elevationY ?? FLAT_TOKEN_BASE_Y,
      }),
    [zone, slot, offsetOptions],
  );

  useEffect(() => {
    invalidate();
  });
  if (!visual.visible && !showZero) return null;

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta < 5 && onSelect) onSelect(zone.zoneId);
  };
  const fallback = (
    <NoiseProceduralFallback
      baseColor={visual.baseColor}
      ringColor={visual.ringColor}
      emissiveIntensity={visual.emissiveIntensity}
    />
  );

  return (
    <group
      name={`noise-token-${zone.zoneId}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      {noiseAsset ? (
        <GltfPieceModel
          previewPath={noiseAsset.path}
          scale={noiseAsset.scale}
          yOffset={noiseAsset.yOffset}
          fallback={fallback}
        />
      ) : (
        fallback
      )}
      {showBadge && (
        <NoiseTokenBadge
          count={visual.count}
          badgeText={visual.badgeText}
          accentColor={visual.accentColor}
        />
      )}
    </group>
  );
}
