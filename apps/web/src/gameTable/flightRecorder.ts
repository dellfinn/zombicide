import type { DoorId, ZoneId } from "../../../../packages/engine/navigation/index.ts";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios/index.ts";
import type { InteractionMode } from "./helpers.ts";

export type FlightRecorderEventKind =
  | "session_start"
  | "ui_click"
  | "mode_change"
  | "command"
  | "command_sequence"
  | "rejection"
  | "snapshot"
  | "error";

export interface BoardDebugSnapshot {
  readonly capturedAt: string;
  readonly scenarioName: string;
  readonly round: number;
  readonly missionStatus: string;
  readonly interactionMode: InteractionMode;
  readonly activeSkillId: string | null;
  readonly selectedZoneId: ZoneId | null;
  readonly hoveredZoneId: ZoneId | null;
  readonly activeCharacter: {
    readonly id: string;
    readonly name: string;
    readonly zoneId: ZoneId | null;
    readonly actionsRemaining: number;
    readonly health: number;
    readonly maxHealth: number;
  };
  readonly accessibleDestinationIds: readonly ZoneId[];
  readonly movementCosts: Readonly<Record<ZoneId, number>>;
  readonly survivors: readonly {
    readonly id: string;
    readonly name: string;
    readonly zoneId: ZoneId;
    readonly actionsRemaining: number;
    readonly health: number;
  }[];
  readonly enemies: readonly {
    readonly id: string;
    readonly typeId: string;
    readonly zoneId: ZoneId;
    readonly health: number;
  }[];
  readonly doors: readonly {
    readonly id: DoorId;
    readonly state: string;
    readonly from: ZoneId | null;
    readonly to: ZoneId | null;
    readonly isVaultDoor: boolean;
  }[];
  readonly objectives: readonly {
    readonly id: string;
    readonly zoneId: ZoneId;
    readonly revealed: boolean;
    readonly color: string;
  }[];
  readonly vaults: readonly {
    readonly id: string;
    readonly zoneId: ZoneId;
    readonly color: string;
    readonly remainingArtifacts: number;
  }[];
}

export interface FlightRecorderEvent {
  readonly seq: number;
  readonly ts: string;
  readonly kind: FlightRecorderEventKind;
  readonly summary: string;
  readonly data?: Readonly<Record<string, unknown>>;
  readonly snapshot?: BoardDebugSnapshot;
}

export interface BuildBoardDebugSnapshotParams {
  readonly match: PlayableMatchState;
  readonly interactionMode: InteractionMode;
  readonly activeSkillId: string | null;
  readonly selectedZoneId: ZoneId | null;
  readonly hoveredZoneId: ZoneId | null;
  readonly activeCharacterId: string;
  readonly activeCharacterName: string;
  readonly activeZoneId: ZoneId | null;
  readonly accessibleDestinationIds: readonly ZoneId[];
  readonly movementCosts: Readonly<Record<ZoneId, number>>;
}

export function buildBoardDebugSnapshot(params: BuildBoardDebugSnapshotParams): BoardDebugSnapshot {
  const {
    match,
    interactionMode,
    activeSkillId,
    selectedZoneId,
    hoveredZoneId,
    activeCharacterId,
    activeCharacterName,
    activeZoneId,
    accessibleDestinationIds,
    movementCosts,
  } = params;

  const activeChar = match.characters[activeCharacterId];
  const connectionByDoorId = new Map<DoorId, { readonly from: ZoneId; readonly to: ZoneId }>();
  for (const conn of Object.values(match.navigation.graph.connections)) {
    if (conn.doorId !== undefined) {
      connectionByDoorId.set(conn.doorId, { from: conn.from, to: conn.to });
    }
  }

  return {
    capturedAt: new Date().toISOString(),
    scenarioName: match.missionDefinition.name,
    round: match.round,
    missionStatus: match.mission.status,
    interactionMode,
    activeSkillId,
    selectedZoneId,
    hoveredZoneId,
    activeCharacter: {
      id: activeCharacterId,
      name: activeCharacterName,
      zoneId: activeZoneId,
      actionsRemaining: activeChar?.actionsRemaining ?? 0,
      health: activeChar?.health ?? 0,
      maxHealth: activeChar?.maxHealth ?? 0,
    },
    accessibleDestinationIds: [...accessibleDestinationIds],
    movementCosts: { ...movementCosts },
    survivors: match.participants.map((p) => {
      const c = match.characters[p.characterId];
      const entity = match.navigation.entities[p.characterId];
      return {
        id: p.characterId,
        name: match.characterDefinitions[p.characterId]?.name ?? p.displayName,
        zoneId: entity?.zoneId ?? c?.zoneId ?? "",
        actionsRemaining: c?.actionsRemaining ?? 0,
        health: c?.health ?? 0,
      };
    }),
    enemies: match.enemies
      .filter((e) => e.health > 0)
      .map((e) => ({
        id: e.id,
        typeId: e.typeId,
        zoneId: e.zoneId,
        health: e.health,
      })),
    doors: Object.values(match.navigation.graph.doors).map((d) => {
      const conn = connectionByDoorId.get(d.id);
      return {
        id: d.id,
        state: d.state,
        from: conn?.from ?? null,
        to: conn?.to ?? null,
        isVaultDoor: d.metadata?.isVaultDoor === true,
      };
    }),
    objectives: Object.values(match.mission.objectiveTokens ?? {})
      .filter((t) => !t.taken)
      .map((t) => ({
        id: t.id,
        zoneId: t.zoneId,
        revealed: t.revealed,
        color: t.color,
      })),
    vaults: (match.missionDefinition.vaults ?? []).map((v) => ({
      id: v.id,
      zoneId: v.zoneId,
      color: v.color,
      remainingArtifacts: match.mission.vaults?.[v.id]?.remainingArtifacts.length ?? 0,
    })),
  };
}

export interface FlightRecorderTransport {
  readonly sendEvent: (event: FlightRecorderEvent) => void;
  readonly clearRemote: () => void;
}

export interface FlightRecorderStore {
  readonly record: (
    kind: FlightRecorderEventKind,
    summary: string,
    data?: Readonly<Record<string, unknown>>,
    snapshot?: BoardDebugSnapshot,
  ) => FlightRecorderEvent;
  readonly getRecentEvents: (limit?: number) => readonly FlightRecorderEvent[];
  readonly clear: () => void;
}

export function createFlightRecorderStore(options?: {
  readonly maxEvents?: number;
  readonly transport?: FlightRecorderTransport;
}): FlightRecorderStore {
  const maxEvents = options?.maxEvents ?? 200;
  const transport = options?.transport;
  const buffer: FlightRecorderEvent[] = [];
  let seq = 0;

  return {
    record(kind, summary, data, snapshot) {
      seq += 1;
      const event: FlightRecorderEvent = {
        seq,
        ts: new Date().toISOString(),
        kind,
        summary,
        ...(data !== undefined ? { data } : {}),
        ...(snapshot !== undefined ? { snapshot } : {}),
      };
      buffer.push(event);
      if (buffer.length > maxEvents) {
        buffer.splice(0, buffer.length - maxEvents);
      }
      transport?.sendEvent(event);
      return event;
    },
    getRecentEvents(limit = 50) {
      if (limit <= 0) return [];
      return buffer.slice(-limit);
    },
    clear() {
      buffer.length = 0;
      transport?.clearRemote();
    },
  };
}

export function formatDiagnosticReport(
  snapshot: BoardDebugSnapshot,
  recentEvents: readonly FlightRecorderEvent[],
): string {
  return JSON.stringify(
    {
      snapshot,
      recentEvents,
    },
    null,
    2,
  );
}

const metaEnv = (import.meta as { readonly env?: { readonly DEV?: boolean } }).env;
export const isDevFlightRecorderEnabled = metaEnv?.DEV === true;

function createBrowserTransport(): FlightRecorderTransport {
  return {
    sendEvent(event) {
      if (!isDevFlightRecorderEnabled || typeof fetch !== "function") return;
      void fetch("/__debug/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
        keepalive: true,
      }).catch(() => {
        /* silencia se dev server não estiver ativo */
      });
    },
    clearRemote() {
      if (!isDevFlightRecorderEnabled || typeof fetch !== "function") return;
      void fetch("/__debug/clear", {
        method: "POST",
        keepalive: true,
      }).catch(() => {
        /* silencia se dev server não estiver ativo */
      });
    },
  };
}

export const devFlightRecorder: FlightRecorderStore = createFlightRecorderStore({
  maxEvents: 250,
  transport: isDevFlightRecorderEnabled ? createBrowserTransport() : undefined,
});

export function recordDevFlightEvent(
  kind: FlightRecorderEventKind,
  summary: string,
  data?: Readonly<Record<string, unknown>>,
  snapshot?: BoardDebugSnapshot,
): void {
  if (!isDevFlightRecorderEnabled) return;
  devFlightRecorder.record(kind, summary, data, snapshot);
}
