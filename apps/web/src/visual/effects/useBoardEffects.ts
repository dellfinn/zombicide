import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayableMatchState } from "../../../../../packages/engine/scenarios";
import type { SoloCommand, SoloCommandResult } from "../../../../../packages/engine/singleplayer";
import type { WorldVec3, ZoneWorldBounds } from "../board";
import { computeEnemySlotOffsets } from "../enemies/layout";
import {
  boardEvents,
  diffMatchBoardEvents,
  resolveCommandVfxEvents,
  type BoardEvent,
  type CombatVfxKind,
  type RichBoardVfxEvent,
  type RichVfxBadgeTone,
} from "./boardEvents";
import { computeEdgeMidpoint, computeMarkerOffset } from "./positioning";
import {
  normalizeZombieClass,
  resolveDeathVfxId,
  type VfxEffectId,
  type VfxZombieClass,
} from "./vfxCatalog";

export type EventCue = {
  readonly id: number;
  readonly kind: CombatVfxKind;
  readonly points: readonly WorldVec3[];
  readonly xp?: number;
  readonly vfxId?: VfxEffectId;
  readonly deathVfxId?: VfxEffectId;
  readonly origin?: WorldVec3;
  readonly zombieClass?: VfxZombieClass;
  readonly isCritical?: boolean;
  readonly badgeText?: string;
  readonly badgeTone?: RichVfxBadgeTone;
  readonly scale?: number;
};

function resolveSurvivorWorldPoint(
  survivorId: string | undefined,
  matchState: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): WorldVec3 | undefined {
  if (survivorId === undefined || survivorId.length === 0) return undefined;
  const zoneId =
    matchState.navigation.entities[survivorId]?.zoneId ?? matchState.characters[survivorId]?.zoneId;
  if (zoneId === undefined) return undefined;
  const zoneBounds = bounds[zoneId];
  return zoneBounds ? zoneBounds.center : undefined;
}

function resolveEnemyWorldPoint(
  enemyId: string | undefined,
  snapshot: PlayableMatchState,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): { readonly point: WorldVec3; readonly zombieClass: VfxZombieClass } | null {
  if (enemyId === undefined || enemyId.length === 0) return null;
  const target =
    snapshot.enemies.find((item) => item.id === enemyId) ??
    afterMatch.enemies.find((item) => item.id === enemyId);
  if (!target) return null;
  const zone = bounds[target.zoneId];
  if (zone === undefined) return null;
  const group = snapshot.enemies.filter((e) => e.health > 0 && e.zoneId === target.zoneId);
  const layout = computeEnemySlotOffsets(zone, group, { definitions: snapshot.enemyDefinitions });
  const point = layout.placements.find((p) => p.enemyId === enemyId)?.worldPosition ?? zone.center;
  return { point, zombieClass: normalizeZombieClass(target.typeId) };
}

function resolveWaveCue(
  zones: readonly string[],
  id: number,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
  vfxId?: VfxEffectId,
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
  if (points.length === 0) return null;
  const hasNecro = zones.some((z) => afterMatch.necromancerSpawnZones?.includes(z) === true);
  return {
    id,
    kind: "wave",
    points,
    vfxId: vfxId ?? (hasNecro ? "necromancer_summon" : undefined),
  };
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
  return {
    id,
    kind: "door",
    vfxId: "door_breach",
    points: [computeEdgeMidpoint(fromBounds, toBounds, 0.2).position],
  };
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

  const resolved = resolveEnemyWorldPoint(event.enemy, snapshot, afterMatch, bounds);
  if (!resolved) return null;
  if (event.kind === "xp") {
    return {
      id,
      kind: "kill",
      vfxId: "melee_sword_slash",
      deathVfxId: resolveDeathVfxId("slash", resolved.zombieClass),
      zombieClass: resolved.zombieClass,
      points: [resolved.point],
      xp: event.amount,
    };
  }
  return {
    id,
    kind: "hit",
    vfxId: "melee_sword_slash",
    zombieClass: resolved.zombieClass,
    points: [resolved.point],
  };
}

function resolveRichEventToCue(
  event: RichBoardVfxEvent,
  id: number,
  snapshot: PlayableMatchState,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): EventCue | null {
  if (event.kind === "wave" && event.waveZones) {
    return resolveWaveCue(event.waveZones, id, afterMatch, bounds, event.vfxId);
  }
  if (event.kind === "door" && event.doorId !== undefined) {
    return resolveDoorCue(event.doorId, id, afterMatch, bounds);
  }

  const origin =
    resolveSurvivorWorldPoint(event.attackerId, snapshot, bounds) ??
    (event.originZoneId !== undefined ? bounds[event.originZoneId]?.center : undefined);

  let targetPoint: WorldVec3 | undefined;
  let zombieClass = event.zombieClass;

  if (event.targetEnemyId !== undefined) {
    const enemyPt = resolveEnemyWorldPoint(event.targetEnemyId, snapshot, afterMatch, bounds);
    if (enemyPt) {
      targetPoint = enemyPt.point;
      zombieClass = zombieClass ?? enemyPt.zombieClass;
    }
  }
  if (!targetPoint && event.targetSurvivorId !== undefined) {
    targetPoint =
      resolveSurvivorWorldPoint(event.targetSurvivorId, afterMatch, bounds) ??
      resolveSurvivorWorldPoint(event.targetSurvivorId, snapshot, bounds);
  }
  if (!targetPoint && event.targetZoneId !== undefined) {
    targetPoint = bounds[event.targetZoneId]?.center;
  }
  if (!targetPoint) return null;

  return {
    id,
    kind: event.kind,
    vfxId: event.vfxId,
    deathVfxId: event.deathVfxId,
    origin,
    points: [targetPoint],
    zombieClass,
    xp: event.xp,
    isCritical: event.isCritical,
    badgeText: event.badgeText,
    badgeTone: event.badgeTone,
    scale: event.scale,
  };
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

  const showCommandEffects = useCallback(
    (
      command: SoloCommand,
      result: SoloCommandResult,
      snapshotBefore?: PlayableMatchState,
      cmdOptions?: { readonly deferWave?: boolean },
    ) => {
      if (!result.ok) return;
      const snap = snapshotBefore ?? before;
      handledRevisionRef.current = result.state.match.revision;
      const richEvents = resolveCommandVfxEvents(command, result, snap, {
        deferWave: cmdOptions?.deferWave ?? suppressAutoWave,
      });
      const nextCues: EventCue[] = [];
      for (const ev of richEvents) {
        const id = ++serial.current;
        const cue = resolveRichEventToCue(ev, id, snap, result.state.match, bounds);
        if (cue) nextCues.push(cue);
      }
      if (nextCues.length > 0) {
        setCues((prev) => [...prev, ...nextCues]);
      }
    },
    [before, bounds, suppressAutoWave],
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

  return { showEffects, showCommandEffects, triggerWaveCue, cues, finish };
}
