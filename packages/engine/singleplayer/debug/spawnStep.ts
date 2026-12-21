import type { DangerLevel } from "../../characters/index.ts";
import type { EnemyState } from "../../enemies/index.ts";
import type { ZoneId } from "../../navigation/index.ts";
import { createTrackedSeededRandom } from "../../persistence/index.ts";
import { resolveSpawnStep, type BoardSpawnToken } from "../../spawning/index.ts";
import { highestDangerLevel, syncMissionSurvivors } from "../solo/stateSync.ts";
import type { SoloMatchState, SoloSpawnedEnemySummary } from "../types.ts";
import { stackZombieDeckTop } from "./sandboxActions.ts";
import {
  emptyResult,
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugDrawnCardView,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from "./types.ts";

type SpawnStepResult = ReturnType<typeof resolveSpawnStep>;
type SpawnEvent = SpawnStepResult["events"][number];

function buildAddedEnemies(state: SoloMatchState, spawnStepRes: SpawnStepResult): EnemyState[] {
  return spawnStepRes.spawnedEnemies.map((rec) => {
    const def = state.match.enemyDefinitions[rec.typeId];
    const necroToken =
      rec.typeId === "necromancer"
        ? spawnStepRes.spawnTokens.find((t) => t.ownerNecromancerId === rec.id)
        : undefined;
    return {
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === "necromancer" ? { entrySpawnZoneId: rec.zoneId } : {}),
      ...(necroToken ? { necromancerSpawnTokenId: necroToken.id } : {}),
    };
  });
}

function recordExtraActivationEvent(
  ev: Extract<SpawnEvent, { type: "EXTRA_ACTIVATION_IGNORED_BLUE" | "EXTRA_ACTIVATION_TRIGGERED" }>,
  events: DebugSimulationEvent[],
): void {
  if (ev.type === "EXTRA_ACTIVATION_IGNORED_BLUE") {
    events.push({
      id: nextEventId("ex-blue"),
      category: "card",
      title: `Extra Activation ignorada (${ev.cardId})`,
      detail: `Zona ${ev.zoneId}: no nível Azul, cartas de Ativação Extra não têm efeito.`,
      zoneId: ev.zoneId,
      cardId: ev.cardId,
    });
    return;
  }
  const cardNote = ev.cardId !== undefined && ev.cardId.length > 0 ? ` · Carta ${ev.cardId}` : "";
  events.push({
    id: nextEventId("ex-trig"),
    category: "card",
    title: `Ativação Extra disparada: ${getEnemyTypeLabelPt(ev.enemyTypeId)}`,
    detail: `Motivo: ${ev.reason} · Zona ${ev.zoneId}${cardNote}`,
    zoneId: ev.zoneId,
    cardId: ev.cardId,
  });
}

function recordSingleSpawnEvent(
  ev: SpawnEvent,
  events: DebugSimulationEvent[],
  spawnedCountByCardZone: Map<string, number>,
  spawnedIdsByCardZone: Map<string, string[]>,
): void {
  if (ev.type === "ZOMBIES_SPAWNED") {
    const key = `${ev.cardId}@${ev.zoneId}`;
    spawnedCountByCardZone.set(key, (spawnedCountByCardZone.get(key) ?? 0) + ev.count);
    spawnedIdsByCardZone.set(key, [...(spawnedIdsByCardZone.get(key) ?? []), ...ev.enemyIds]);
    events.push({
      id: nextEventId("zspawn"),
      category: "spawn",
      title: `Spawn: ${ev.count}× ${getEnemyTypeLabelPt(ev.enemyTypeId)} (${ev.cardId})`,
      detail: `Zona ${ev.zoneId} · IDs: ${ev.enemyIds.join(", ")}`,
      zoneId: ev.zoneId,
      cardId: ev.cardId,
    });
    return;
  }
  if (ev.type === "DOUBLE_SPAWN_QUEUED") {
    events.push({
      id: nextEventId("dbl"),
      category: "card",
      title: `Double Spawn (${ev.multiplierCards}× na próxima zona)`,
      detail: `${ev.fromZoneId} → ${ev.nextZoneId}${ev.wrappedAround ? " (wrap-around para 1ª zona!)" : ""}`,
      fromZoneId: ev.fromZoneId,
      toZoneId: ev.nextZoneId,
      zoneId: ev.nextZoneId,
    });
    return;
  }
  if (ev.type === "EXTRA_ACTIVATION_IGNORED_BLUE" || ev.type === "EXTRA_ACTIVATION_TRIGGERED") {
    recordExtraActivationEvent(ev, events);
    return;
  }
  if (ev.type === "NECROMANCER_SPAWNED") recordNecroSpawnEvent(ev, events, spawnedIdsByCardZone);
}

function recordNecroSpawnEvent(
  ev: Extract<SpawnEvent, { type: "NECROMANCER_SPAWNED" }>,
  events: DebugSimulationEvent[],
  spawnedIdsByCardZone: Map<string, string[]>,
): void {
  const necroKey = `necromancer@${ev.zoneId}`;
  const immediateId = ev.immediateCardId;
  const hasImmediate = immediateId !== null && immediateId !== undefined && immediateId.length > 0;
  const extraIds = hasImmediate
    ? (spawnedIdsByCardZone.get(`${immediateId}@${ev.zoneId}`) ?? [])
    : [];
  spawnedIdsByCardZone.set(necroKey, [
    ...(spawnedIdsByCardZone.get(necroKey) ?? []),
    ev.enemyId,
    ...extraIds,
  ]);
  events.push({
    id: nextEventId("necro"),
    category: "spawn",
    title: `Necromante surgiu na zona ${ev.zoneId}!`,
    detail: `Inimigo ${ev.enemyId} + Token ${ev.tokenId}${hasImmediate ? ` + Carta imediata ${immediateId}` : ""}`,
    zoneId: ev.zoneId,
    enemyId: ev.enemyId,
  });
}

function buildDrawnCardViews(
  state: SoloMatchState,
  spawnStepRes: SpawnStepResult,
  dangerLevel: DangerLevel,
  spawnedCountByCardZone: Map<string, number>,
  spawnedIdsByCardZone: Map<string, string[]>,
): DebugDrawnCardView[] {
  return spawnStepRes.drawnCards.map((rec) => {
    const card = state.zombieDeck.cardsById[rec.cardId];
    const directIds = spawnedIdsByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? [];
    const necroIds =
      rec.category === "necromancer"
        ? (spawnedIdsByCardZone.get(`necromancer@${rec.zoneId}`) ?? [])
        : [];
    const spawnedEnemyIds = [...new Set([...directIds, ...necroIds])];
    const spawnedCount = Math.max(
      spawnedCountByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? 0,
      spawnedEnemyIds.length,
    );
    return {
      card,
      zoneId: rec.zoneId,
      dangerLevel,
      wrapAroundPass: rec.wrapAroundPass,
      reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
      effectSummary: formatZombieCardEffect(card, dangerLevel),
      spawnedCount,
      spawnedEnemyIds,
    };
  });
}

function buildSpawnStepSummary(
  state: SoloMatchState,
  nextState: SoloMatchState,
  spawnStepRes: SpawnStepResult,
  addedEnemies: readonly EnemyState[],
  dangerLevel: DangerLevel,
): DebugStepSummary {
  const events: DebugSimulationEvent[] = [];
  const countMap = new Map<string, number>();
  const idMap = new Map<string, string[]>();
  for (const ev of spawnStepRes.events) recordSingleSpawnEvent(ev, events, countMap, idMap);

  const drawnCards = buildDrawnCardViews(state, spawnStepRes, dangerLevel, countMap, idMap);
  const spawnedEnemies: SoloSpawnedEnemySummary[] = addedEnemies.map((e) => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }));
  const fallback: DebugSimulationEvent[] = [
    {
      id: nextEventId("spawn-none"),
      category: "card",
      title: `Spawn concluído (${drawnCards.length} carta(s))`,
      detail: `Nível ${dangerLevel.toUpperCase()}: nenhum zumbi entrou nesta compra.`,
    },
  ];
  return {
    ok: true,
    state: nextState,
    message: `Passo 2 (Spawn · Nível ${dangerLevel.toUpperCase()}): ${drawnCards.length} carta(s) comprada(s), ${spawnedEnemies.length} zumbi(s) spawnado(s).`,
    events: events.length > 0 ? events : fallback,
    drawnCards,
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies,
    newlyDeadSurvivorIds: [],
    extraActivations: spawnStepRes.extraActivations.map((e) => e.enemyTypeId),
  };
}

/**
 * Executa isoladamente o Passo 2 da Fase dos Zumbis (Compra de cartas Z01–Z54 em ordem horária
 * nas Spawn Zones ativas, Double Spawn encadeado, wrap-around, Extra Activation e Necromante).
 */
export function debugRunSpawnStep(
  state: SoloMatchState,
  options?: { readonly dangerLevelOverride?: DangerLevel },
): DebugStepSummary {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const dangerLevel =
    options?.dangerLevelOverride ?? highestDangerLevel(Object.values(state.match.characters));
  const spawnStepRes = resolveSpawnStep(
    { spawnState: state.match.spawning, deck: state.zombieDeck, spawnTokens: state.spawnTokens },
    {
      dangerLevel,
      random: rng.next,
      unlockedColors: state.match.mission.activatedSpawnColors,
      survivorCount: state.match.participants.length,
    },
  );
  const addedEnemies = buildAddedEnemies(state, spawnStepRes);
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: spawnStepRes.spawnState,
    enemies: [...state.match.enemies, ...addedEnemies],
    spawnZones: spawnStepRes.spawnTokens.filter((t) => t.active).map((t) => t.zoneId),
  };
  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    zombieDeck: spawnStepRes.deck,
    spawnTokens: spawnStepRes.spawnTokens,
    match: {
      ...nextMatchBase,
      mission: syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, spawnStepRes.spawnTokens),
    },
  };
  return buildSpawnStepSummary(state, nextState, spawnStepRes, addedEnemies, dangerLevel);
}

/**
 * Compra e resolve 1 carta de spawn isolada em uma zona escolhida (opcionalmente forçando
 * o ID da carta selecionada `Z01–Z54` no topo do baralho antes da compra).
 */
export function debugDrawSpawnCard(
  state: SoloMatchState,
  options: {
    readonly zoneId: ZoneId;
    readonly forcedCardId?: string;
    readonly dangerLevelOverride?: DangerLevel;
  },
): DebugStepSummary {
  if (!(options.zoneId in state.match.navigation.graph.zones)) {
    return emptyResult(state, `Zona "${options.zoneId}" não existe neste cenário.`, false);
  }
  let workingState = state;
  if (options.forcedCardId !== undefined && options.forcedCardId.length > 0) {
    const stacked = stackZombieDeckTop(workingState, [options.forcedCardId]);
    if (!stacked.ok) return stacked;
    workingState = stacked.state;
  }
  const tempToken: BoardSpawnToken = {
    id: `debug-single-draw-${options.zoneId}`,
    zoneId: options.zoneId,
    kind: "standard",
    color: "red",
    active: true,
    clockwiseOrder: 0,
  };
  const res = debugRunSpawnStep(
    { ...workingState, spawnTokens: [tempToken] },
    { dangerLevelOverride: options.dangerLevelOverride },
  );
  const mergedTokens = [
    ...workingState.spawnTokens,
    ...res.state.spawnTokens.filter((t) => t.id !== tempToken.id),
  ];
  const finalState: SoloMatchState = {
    ...res.state,
    spawnTokens: mergedTokens,
    match: {
      ...res.state.match,
      spawnZones: mergedTokens.filter((t) => t.active).map((t) => t.zoneId),
    },
  };
  const summary = res.drawnCards.map((c) => `${c.card.id} (${c.effectSummary})`).join(", ");
  return {
    ...res,
    state: finalState,
    message: `Compra isolada em ${options.zoneId}: ${summary.length > 0 ? summary : "nenhuma carta"}.`,
  };
}
