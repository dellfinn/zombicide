import type { ZoneId } from "../../navigation/index.ts";
import type { SpawnState } from "../../spawning/index.ts";
import { syncMissionSurvivors } from "../solo/stateSync.ts";
import type { SoloMatchState } from "../types.ts";
import { emptyResult, getEnemyTypeLabelPt, nextEventId, type DebugStepSummary } from "./types.ts";

function buildMovedEnemyResult(
  nextState: SoloMatchState,
  enemyId: string,
  typeId: string,
  fromZone: ZoneId,
  targetZoneId: ZoneId,
): DebugStepSummary {
  const label = getEnemyTypeLabelPt(typeId);
  return {
    ok: true,
    state: nextState,
    message: `${label} (${enemyId}) movido de ${fromZone} para ${targetZoneId}.`,
    events: [
      {
        id: nextEventId("move-enemy"),
        category: "sandbox",
        title: `Teleporte: ${label}`,
        detail: `${enemyId}: ${fromZone} → ${targetZoneId}`,
        fromZoneId: fromZone,
        toZoneId: targetZoneId,
        zoneId: targetZoneId,
        enemyId,
      },
    ],
    drawnCards: [],
    enemyMoves: [
      { enemyId, typeId, fromZoneId: fromZone, toZoneId: targetZoneId, step: "first_action" },
    ],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  };
}

export function debugMoveEnemy(
  state: SoloMatchState,
  enemyId: string,
  targetZoneId: ZoneId,
): DebugStepSummary {
  const existing = state.match.enemies.find((e) => e.id === enemyId);
  if (!existing) return emptyResult(state, `Inimigo "${enemyId}" não encontrado.`, false);
  if (!(targetZoneId in state.match.navigation.graph.zones)) {
    return emptyResult(state, `Zona "${targetZoneId}" não existe neste cenário.`, false);
  }
  const nextSpawning: SpawnState = {
    ...state.match.spawning,
    enemies: state.match.spawning.enemies.map((e) =>
      e.id === enemyId ? { ...e, zoneId: targetZoneId } : e,
    ),
  };
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: nextSpawning,
    enemies: state.match.enemies.map((e) =>
      e.id === enemyId ? { ...e, zoneId: targetZoneId } : e,
    ),
  };
  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  };
  return buildMovedEnemyResult(nextState, enemyId, existing.typeId, existing.zoneId, targetZoneId);
}

export function debugSetZoneNoise(
  state: SoloMatchState,
  zoneId: ZoneId,
  amount: number,
): DebugStepSummary {
  if (!(zoneId in state.match.navigation.graph.zones)) {
    return emptyResult(state, `Zona "${zoneId}" não existe neste cenário.`, false);
  }
  const clamped = Math.max(0, Math.floor(amount));
  const nextNoise: Record<ZoneId, number> = { ...state.match.noiseByZone };
  if (clamped === 0) delete nextNoise[zoneId];
  else nextNoise[zoneId] = clamped;
  const nextState: SoloMatchState = {
    ...state,
    match: { ...state.match, revision: state.match.revision + 1, noiseByZone: nextNoise },
  };
  return emptyResult(
    nextState,
    clamped === 0
      ? `Ruído limpo na zona ${zoneId}.`
      : `Ruído na zona ${zoneId} definido para ${clamped}.`,
    true,
    [
      {
        id: nextEventId("noise"),
        category: "sandbox",
        title: clamped === 0 ? `Ruído limpo (${zoneId})` : `Ruído +${clamped} (${zoneId})`,
        detail: `Zona ${zoneId} agora tem ${clamped} ficha(s) de ruído.`,
        zoneId,
      },
    ],
  );
}
