import type { ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { ObjectiveBeaconLabel, useBeaconMaterials } from "./ObjectiveBeaconParts";
import {
  ObjectiveBeaconVisuals,
  resolveObjectiveConfig,
  useBeaconAnimation,
  type ObjectiveKind,
} from "./ObjectiveBeaconVisuals";
import { computeMarkerOffset } from "./positioning";
import { getBeaconVisualState } from "./stateMapping";
import { DEFAULT_TILE_SIZE, TABLETOP_SURFACE_Y, type ObjectiveBeacon3DProps } from "./types";

export type { ObjectiveKind };

export interface ObjectiveBeacon3DExtendedProps extends ObjectiveBeacon3DProps {
  readonly objectiveColor?: "red" | "blue" | "green";
  readonly objectiveKind?: ObjectiveKind;
  readonly tileSize?: number;
}

function useBeaconInteraction(
  id: string,
  zoneId: string,
  hovered: boolean,
  setHovered: (value: boolean) => void,
  onSelect?: (id: string, zoneId: string) => void,
) {
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta < 5 && onSelect) onSelect(id, zoneId);
  };
  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (onSelect) setHovered(true);
  };
  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (hovered) setHovered(false);
  };
  return { handleClick, handlePointerOver, handlePointerOut };
}

export function ObjectiveBeacon3D(props: ObjectiveBeacon3DExtendedProps) {
  const {
    id,
    zone,
    status,
    variant = "beacon",
    objectiveColor = "red",
    objectiveKind,
    tileSize = DEFAULT_TILE_SIZE,
    slot = "center",
    offsetOptions,
    label,
    enablePointLight = false,
    animate = true,
    showLabel = false,
    onSelect,
  } = props;
  const [hovered, setHovered] = useState(false);
  const flameRef = useRef<THREE.Group>(null);
  const bookRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        ...offsetOptions,
        elevationY: offsetOptions?.elevationY ?? TABLETOP_SURFACE_Y,
      }),
    [zone, slot, offsetOptions],
  );
  const config = useMemo(
    () => resolveObjectiveConfig(id, variant, objectiveColor, objectiveKind),
    [id, variant, objectiveColor, objectiveKind],
  );
  const visual = useMemo(() => getBeaconVisualState(status, variant), [status, variant]);
  const mats = useBeaconMaterials(visual, hovered);
  const showBeaconFlame =
    config.resolvedKind === "beacon" && variant === "beacon" && visual.hasFlame;

  useBeaconAnimation({
    shouldAnimateFlame: animate && showBeaconFlame && visual.pulseSpeed > 0,
    shouldAnimateBook: animate && config.resolvedKind === "black_book" && variant === "beacon",
    visual,
    enablePointLight,
    flameRef,
    bookRef,
    lightRef,
  });

  const { handleClick, handlePointerOver, handlePointerOut } = useBeaconInteraction(
    id,
    zone.zoneId,
    hovered,
    setHovered,
    onSelect,
  );

  return (
    <group
      name={`objective-${variant}-${id}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      <ObjectiveBeaconVisuals
        sealKind={config.sealKind}
        resolvedKind={config.resolvedKind}
        status={status}
        hovered={hovered}
        tileSize={tileSize}
        zone={zone}
        enablePointLight={enablePointLight}
        showBeaconFlame={showBeaconFlame}
        animate={animate}
        glbAsset={config.glbAsset}
        mats={mats}
        visual={visual}
        bookRef={bookRef}
        flameRef={flameRef}
        lightRef={lightRef}
      />
      {onSelect && (
        <mesh
          position={[0, 0.28, 0]}
          material={mats.pool.hitboxMaterial}
          onClick={handleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <cylinderGeometry args={[0.64, 0.64, 0.64, 16]} />
        </mesh>
      )}
      {(showLabel || hovered) && (
        <ObjectiveBeaconLabel displayLabel={label ?? visual.label} ringColor={config.ringColor} />
      )}
    </group>
  );
}
