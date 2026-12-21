import type {
  ConfirmedMovementTrack,
  EntityId,
  MutableVec3Like,
  SampledMovementPose,
  WorldVec3,
  ZoneId,
  ZoneWorldBounds,
} from "./types.ts";

export const DEFAULT_MOVEMENT_DURATION_MS = 320;
export const DEFAULT_MOVEMENT_ARC_HEIGHT = 0.22;

export interface CreateMovementTrackOptions {
  readonly entityId: EntityId;
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>;
  readonly confirmedRevision: number;
  readonly startedAtMs: number;
  readonly durationMs?: number;
  readonly arcHeight?: number;
}

/**
 * Verifica se houve transição de zona confirmada pelo servidor/domínio.
 */
export function hasConfirmedZoneChanged(
  previousConfirmedZoneId: ZoneId | undefined,
  nextConfirmedZoneId: ZoneId | undefined,
): boolean {
  if (
    previousConfirmedZoneId === undefined ||
    previousConfirmedZoneId.length === 0 ||
    nextConfirmedZoneId === undefined ||
    nextConfirmedZoneId.length === 0
  ) {
    return false;
  }
  return previousConfirmedZoneId !== nextConfirmedZoneId;
}

/**
 * Cria uma trilha de interpolação visual estritamente entre posições confirmadas pelo servidor/domínio.
 * Mantém a base da miniatura apoiada em `Y = 0` no início e no fim do trajeto.
 */
export function createConfirmedMovementTrack(
  options: CreateMovementTrackOptions,
): ConfirmedMovementTrack | null {
  if (options.fromZoneId === options.toZoneId) return null;

  const fromBounds: ZoneWorldBounds | undefined = options.zoneBounds[options.fromZoneId];
  const toBounds: ZoneWorldBounds | undefined = options.zoneBounds[options.toZoneId];
  if (fromBounds === undefined || toBounds === undefined) return null;

  const durationMs = Math.max(1, options.durationMs ?? DEFAULT_MOVEMENT_DURATION_MS);
  const arcHeight = Math.max(0, options.arcHeight ?? DEFAULT_MOVEMENT_ARC_HEIGHT);

  return {
    entityId: options.entityId,
    fromZoneId: options.fromZoneId,
    toZoneId: options.toZoneId,
    fromWorld: [fromBounds.center[0], 0, fromBounds.center[2]],
    toWorld: [toBounds.center[0], 0, toBounds.center[2]],
    startedAtMs: options.startedAtMs,
    durationMs,
    confirmedRevision: options.confirmedRevision,
    arcHeight,
  };
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/**
 * Amostra a posição interpolada de uma entidade em movimento confirmado.
 */
export function sampleMovementTrack(
  track: ConfirmedMovementTrack,
  nowMs: number,
): SampledMovementPose {
  const elapsed = nowMs - track.startedAtMs;
  const rawProgress =
    elapsed <= 0 ? 0 : elapsed >= track.durationMs ? 1 : elapsed / track.durationMs;
  const eased = easeOutCubic(rawProgress);
  const done = rawProgress >= 1;

  const x = track.fromWorld[0] + (track.toWorld[0] - track.fromWorld[0]) * eased;
  const z = track.fromWorld[2] + (track.toWorld[2] - track.fromWorld[2]) * eased;
  const y = done ? 0 : Math.sin(rawProgress * Math.PI) * track.arcHeight;

  return {
    position: [x, y, z],
    progress: rawProgress,
    done,
  };
}

/**
 * Versão sem alocação de `sampleMovementTrack` para uso dentro de `useFrame`.
 * Retorna `true` se a animação terminou (`done`).
 */
export function sampleMovementTrackInto(
  track: ConfirmedMovementTrack,
  nowMs: number,
  out: MutableVec3Like,
): boolean {
  const elapsed = nowMs - track.startedAtMs;
  const rawProgress =
    elapsed <= 0 ? 0 : elapsed >= track.durationMs ? 1 : elapsed / track.durationMs;
  const eased = easeOutCubic(rawProgress);
  const done = rawProgress >= 1;

  out.x = track.fromWorld[0] + (track.toWorld[0] - track.fromWorld[0]) * eased;
  out.z = track.fromWorld[2] + (track.toWorld[2] - track.fromWorld[2]) * eased;
  out.y = done ? 0 : Math.sin(rawProgress * Math.PI) * track.arcHeight;

  return done;
}

/**
 * Calcula a posição confirmada em repouso (`Y = 0`) de uma zona.
 */
export function getConfirmedRestingWorldPosition(
  zoneId: ZoneId,
  zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>,
): WorldVec3 | null {
  const bounds: ZoneWorldBounds | undefined = zoneBounds[zoneId];
  if (bounds === undefined) return null;
  return [bounds.center[0], 0, bounds.center[2]];
}
