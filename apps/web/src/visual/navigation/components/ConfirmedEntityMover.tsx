import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type ReactNode } from "react";
import type * as THREE from "three";
import {
  createConfirmedMovementTrack,
  getConfirmedRestingWorldPosition,
  hasConfirmedZoneChanged,
  sampleMovementTrackInto,
} from "../interpolation";
import type { ConfirmedMovementTrack, EntityId, ZoneId, ZoneWorldBounds } from "../types";

export interface ConfirmedEntityMoverProps {
  readonly entityId: EntityId;
  readonly confirmedZoneId: ZoneId;
  readonly confirmedRevision: number;
  readonly zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>;
  readonly durationMs?: number;
  readonly arcHeight?: number;
  readonly children: ReactNode;
}

function useConfirmedMovementRefs(props: Omit<ConfirmedEntityMoverProps, "children">) {
  const { entityId, confirmedZoneId, confirmedRevision, zoneBounds, durationMs, arcHeight } = props;
  const invalidate = useThree((state) => state.invalidate);
  const groupRef = useRef<THREE.Group | null>(null);
  const lastZoneRef = useRef<ZoneId>(confirmedZoneId);
  const activeTrackRef = useRef<ConfirmedMovementTrack | null>(null);

  useEffect(() => {
    const previousZone = lastZoneRef.current;
    if (hasConfirmedZoneChanged(previousZone, confirmedZoneId)) {
      activeTrackRef.current = createConfirmedMovementTrack({
        entityId,
        fromZoneId: previousZone,
        toZoneId: confirmedZoneId,
        zoneBounds,
        confirmedRevision,
        startedAtMs: performance.now(),
        durationMs,
        arcHeight,
      });
      lastZoneRef.current = confirmedZoneId;
      invalidate();
      return;
    }
    const resting = getConfirmedRestingWorldPosition(confirmedZoneId, zoneBounds);
    if (resting && groupRef.current && !activeTrackRef.current) {
      groupRef.current.position.set(resting[0], resting[1], resting[2]);
      invalidate();
    }
    lastZoneRef.current = confirmedZoneId;
  }, [entityId, confirmedZoneId, confirmedRevision, zoneBounds, durationMs, arcHeight, invalidate]);

  return { groupRef, activeTrackRef, invalidate };
}

/**
 * Interpola visualmente uma miniatura/entidade apenas entre posições confirmadas
 * pelo servidor/domínio, com zero alocações em `useFrame` e suporte a `frameloop="demand"`.
 */
export function ConfirmedEntityMover({ children, ...rest }: ConfirmedEntityMoverProps) {
  const { groupRef, activeTrackRef, invalidate } = useConfirmedMovementRefs(rest);

  useFrame(() => {
    const track = activeTrackRef.current;
    const group = groupRef.current;
    if (!track || !group) return;
    if (sampleMovementTrackInto(track, performance.now(), group.position)) {
      activeTrackRef.current = null;
    }
    invalidate();
  });

  const initialPos = getConfirmedRestingWorldPosition(rest.confirmedZoneId, rest.zoneBounds) ?? [
    0, 0, 0,
  ];

  return (
    <group
      ref={groupRef}
      name={`confirmed-entity-${rest.entityId}`}
      position={[initialPos[0], initialPos[1], initialPos[2]]}
    >
      {children}
    </group>
  );
}
