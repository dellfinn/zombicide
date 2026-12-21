import { Html } from "../HtmlOverlay";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { PortalAura } from "./PortalAura";
import { computeMarkerOffset } from "./positioning";
import { computeSpawnSealMetrics, type SpawnMarkerColor } from "./spawnSealConfig";
import { getSpawnZoneVisualState } from "./stateMapping";
import { DEFAULT_TILE_SIZE, TABLETOP_SURFACE_Y, type SpawnZoneMarker3DProps } from "./types";

export interface SpawnZoneMarker3DExtendedProps extends SpawnZoneMarker3DProps {
  readonly color?: SpawnMarkerColor;
  readonly matchSeed?: string;
}

function SpawnZoneLabel({
  text,
  borderColor,
}: {
  readonly text: string;
  readonly borderColor: string;
}) {
  return (
    <Html position={[0, 0.42, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        style={{
          padding: "2px 7px",
          borderRadius: "4px",
          background: "rgba(24, 12, 14, 0.9)",
          border: `1px solid ${borderColor}`,
          color: "#f6e7d8",
          fontSize: "11px",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        {text}
      </div>
    </Html>
  );
}

export function SpawnZoneMarker3D(props: SpawnZoneMarker3DExtendedProps) {
  const { id, zone, active, offsetOptions, label, onSelect } = props;
  const variant = props.variant ?? "standard";
  const color = props.color ?? "red";
  const tileSize = props.tileSize ?? DEFAULT_TILE_SIZE;
  const slot = props.slot ?? "center";
  const animate = props.animate ?? true;
  const showLabel = props.showLabel ?? false;

  const invalidate = useThree((store) => store.invalidate);
  const visual = useMemo(() => getSpawnZoneVisualState(active, variant), [active, variant]);
  const metrics = useMemo(() => computeSpawnSealMetrics(tileSize, zone), [tileSize, zone]);
  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        ...offsetOptions,
        elevationY: offsetOptions?.elevationY ?? TABLETOP_SURFACE_Y,
      }),
    [zone, slot, offsetOptions],
  );

  useEffect(() => {
    invalidate();
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta < 5 && onSelect) onSelect(zone.zoneId);
  };

  return (
    <group
      name={`spawn-zone-${id ?? zone.zoneId}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      <PortalAura
        variant={variant}
        color={color}
        active={active}
        tileSize={tileSize}
        zoneBounds={zone}
        animate={animate}
      />
      {onSelect && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} visible={false}>
          <circleGeometry args={[metrics.hitboxRadius, 24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {showLabel && <SpawnZoneLabel text={label ?? visual.label} borderColor={visual.runeColor} />}
    </group>
  );
}
