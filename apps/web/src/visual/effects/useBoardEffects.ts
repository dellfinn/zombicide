import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayableMatchState } from "../../../../../packages/engine/scenarios";
import type { SoloCommandResult } from "../../../../../packages/engine/singleplayer";
import type { WorldVec3, ZoneWorldBounds } from "../board";
import { computeEnemySlotOffsets } from "../enemies/layout";
import {
  boardEvents,
  diffMatchBoardEvents,
  type BoardEvent,
  type CombatVfxKind,
} from "./boardEvents";
import { computeEdgeMidpoint, computeMarkerOffset } from "./positioning";

export type EventCue = {
  readonly id: number;
  readonly kind: CombatVfxKind;
  readonly points: readonly WorldVec3[];
  readonly xp?: number;
};

function resolveWaveCue(
  zones: readonly string[],
  id: number,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): EventCue | null {
  const points = zones.flatMap((zone) => {
    const zoneBounds = bounds[zone];
    if (zoneBounds === undefined) return [];
    const isNecroOnly =
      afterMatch.necromancerSpawnZones?.includes(zone) === true &&
      !afterMatch.spawnZones.includes(zone);
    return [
      computeMarkerOffset(zoneBounds, isNecroOnly ? "northeast" : "northwest", { elevationY: 0.2 }),
    ];
  });
  return points.length > 0 ? { id, kind: "wave", points } : null;
}

function resolveDoorCue(
  doorId: string,
  id: number,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): EventCue | null {
  const conn = Object.values(afterMatch.navigation.graph.connections).find(
    (c) => c.doorId === doorId,
  );
  if (!conn) return null;
  const fromBounds = bounds[conn.from];
  const toBounds = bounds[conn.to];
  if (fromBounds === undefined || toBounds === undefined) return null;
  return { id, kind: "door", points: [computeEdgeMidpoint(fromBounds, toBounds, 0.2).position] };
}

function resolveEventToCue(
  event: BoardEvent,
  id: number,
  snapshot: PlayableMatchState,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): EventCue | null {
  if (event.kind === "wave") return resolveWaveCue(event.zones, id, afterMatch, bounds);
  if (event.kind === "door") return resolveDoorCue(event.doorId, id, afterMatch, bounds);

  const target =
    snapshot.enemies.find((item) => item.id === event.enemy) ??
    afterMatch.enemies.find((item) => item.id === event.enemy);
  if (!target) return null;
  const zone = bounds[target.zoneId];
  if (zone === undefined) return null;
  const group = snapshot.enemies.filter((e) => e.health > 0 && e.zoneId === target.zoneId);
  const layout = computeEnemySlotOffsets(zone, group, { definitions: snapshot.enemyDefinitions });
  const point =
    layout.placements.find((p) => p.enemyId === event.enemy)?.worldPosition ?? zone.center;
  if (event.kind === "xp") return { id, kind: "kill", points: [point], xp: event.amount };
  return { id, kind: "hit", points: [point] };
}

export interface UseBoardEffectsOptions {
  readonly suppressAutoWave?: boolean;
}

export function useBoardEffects(
  before: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
  options?: UseBoardEffectsOptions,
) {
  const [cues, setCues] = useState<EventCue[]>([]);
  const serial = useRef(0);
  const prevMatchRef = useRef<PlayableMatchState | null>(null);
  const handledRevisionRef = useRef<number | null>(null);
  const suppressAutoWave = options?.suppressAutoWave === true;

  const enqueueEvents = useCallback(
    (
      events: readonly BoardEvent[],
      snapshot: PlayableMatchState,
      afterMatch: PlayableMatchState,
    ) => {
      const nextCues: EventCue[] = [];
      for (const event of events) {
        const id = ++serial.current;
        const cue = resolveEventToCue(event, id, snapshot, afterMatch, bounds);
        if (cue) nextCues.push(cue);
      }
      if (nextCues.length > 0) setCues((prev) => [...prev, ...nextCues]);
    },
    [bounds],
  );

  const showEffects = useCallback(
    (result: SoloCommandResult) => {
      handledRevisionRef.current = result.state.match.revision;
      enqueueEvents(boardEvents(result), before, result.state.match);
    },
    [before, enqueueEvents],
  );

  const triggerWaveCue = useCallback(
    (zones: readonly string[]) => {
      if (zones.length === 0) return;
      enqueueEvents([{ kind: "wave", zones: [...zones] }], before, before);
    },
    [before, enqueueEvents],
  );

  useEffect(() => {
    const previous = prevMatchRef.current;
    prevMatchRef.current = before;
    if (!previous || previous === before || handledRevisionRef.current === before.revision) return;
    const rawEvents = diffMatchBoardEvents(previous, before);
    const events = suppressAutoWave
      ? rawEvents.filter((event) => event.kind !== "wave")
      : rawEvents;
    if (events.length > 0) enqueueEvents(events, previous, before);
  }, [before, enqueueEvents, suppressAutoWave]);

  const finish = useCallback((id: number) => {
    setCues((prev) => prev.filter((c) => c.id !== id));
  }, []);

  return { showEffects, triggerWaveCue, cues, finish };
}
