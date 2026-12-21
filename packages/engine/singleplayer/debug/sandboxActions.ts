import type { EnemyState } from "../../enemies/index.ts";
import { checkInventoryConservation } from "../../inventory/index.ts";
import type { ZoneId } from "../../navigation/index.ts";
import {
  checkPoolConservation,
  checkZombieDeckConservation,
  resolveSpawn,
  returnSpawnedEnemyToReserve,
  type EnemyTypeId,
} from "../../spawning/index.ts";
import { highestDangerLevel, syncMissionSurvivors } from "../solo/stateSync.ts";
import type { SoloMatchState, SoloSpawnedEnemySummary } from "../types.ts";
import {
  emptyResult,
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugInvariantsReport,
  type DebugStepSummary,
} from "./types.ts";

export { debugMoveEnemy, debugSetZoneNoise } from "./sandboxEnemyActions.ts";
export {
  debugMoveSurvivor,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
} from "./sandboxSurvivorActions.ts";

export function getDebugInvariants(state: SoloMatchState): DebugInvariantsReport {
  const poolCheck = checkPoolConservation(state.match.spawning);
  const expectedZombieCards = Object.keys(state.zombieDeck.cardsById).length;
  const zombieDeckCheck = checkZombieDeckConservation(state.zombieDeck, expectedZombieCards);
  const invCheck = checkInventoryConservation(
    state.match.equipmentDeck,
    Object.values(state.match.inventories),
    state.match.conservation.expectedEquipmentCards,
  );

  return {
    poolValid: poolCheck.valid,
    poolViolations: poolCheck.violations,
    zombieDeckValid: zombieDeckCheck.valid,
    zombieDeckTotal: zombieDeckCheck.totalCards,
    zombieDeckExpected: expectedZombieCards,
    zombieDeckViolations: zombieDeckCheck.violations,
    inventoryValid: invCheck.valid,
    highestDangerLevel: highestDangerLevel(Object.values(state.match.characters)),
  };
}

/**
 * Empilha uma ou mais cartas (`Z01–Z54`) no topo exato da pilha de compras do Zombie Deck,
 * preservando a conservação exata de todas as cartas do baralho (sem duplicar nem perder cartas).
 */
export function stackZombieDeckTop(
  state: SoloMatchState,
  cardIds: readonly string[],
): DebugStepSummary {
  const validIds: string[] = [];
  const seen = new Set<string>();
  for (const raw of cardIds) {
    const id = raw.trim().toUpperCase();
    if (!(id in state.zombieDeck.cardsById) || seen.has(id)) continue;
    seen.add(id);
    validIds.push(id);
  }
  if (validIds.length === 0) {
    return emptyResult(state, "Nenhuma carta válida selecionada para empilhar no topo.", false);
  }
  const stackedSet = new Set(validIds);
  const nextState: SoloMatchState = {
    ...state,
    zombieDeck: {
      ...state.zombieDeck,
      drawPile: [...validIds, ...state.zombieDeck.drawPile.filter((id) => !stackedSet.has(id))],
      discardPile: state.zombieDeck.discardPile.filter((id) => !stackedSet.has(id)),
    },
    match: { ...state.match, revision: state.match.revision + 1 },
  };
  const label = validIds.join(" → ");
  return emptyResult(nextState, `Cartas empilhadas no topo do Zombie Deck: ${label}.`, true, [
    {
      id: nextEventId("stack"),
      category: "card",
      title: `Topo do baralho configurado (${validIds.length})`,
      detail: `Próxima(s) carta(s): ${label}`,
      cardId: validIds[0],
    },
  ]);
}

function buildSpawnEnemyResult(
  nextState: SoloMatchState,
  typeId: EnemyTypeId,
  zoneId: ZoneId,
  added: readonly EnemyState[],
  extraActivationTriggered: boolean,
): DebugStepSummary {
  const spawnedEnemies: SoloSpawnedEnemySummary[] = added.map((e) => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }));
  const label = getEnemyTypeLabelPt(typeId);
  const extraNote = extraActivationTriggered
    ? " (estoque esgotado — dispararia Ativação Extra!)"
    : "";
  return {
    ok: true,
    state: nextState,
    message: `Spawn manual: ${added.length}× ${label} em ${zoneId}.${extraNote}`,
    events: [
      {
        id: nextEventId("spawn"),
        category: "spawn",
        title: `Spawn manual: ${added.length}× ${label}`,
        detail: `Zona ${zoneId}${extraNote}`,
        zoneId,
        enemyId: added[0]?.id,
      },
    ],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies,
    newlyDeadSurvivorIds: [],
    extraActivations: extraActivationTriggered ? [typeId] : [],
  };
}

export function debugSpawnEnemy(
  state: SoloMatchState,
  options: { readonly typeId: EnemyTypeId; readonly zoneId: ZoneId; readonly count?: number },
): DebugStepSummary {
  const count = Math.max(1, Math.min(20, Math.floor(options.count ?? 1)));
  if (!(options.zoneId in state.match.navigation.graph.zones)) {
    return emptyResult(state, `Zona "${options.zoneId}" não existe neste cenário.`, false);
  }
  const res = resolveSpawn(state.match.spawning, {
    typeId: options.typeId,
    zoneId: options.zoneId,
    count,
    exhaustionPolicy: "partial_and_extra_activation",
  });
  if (!res.ok) {
    return emptyResult(
      state,
      `Não foi possível spawnar ${options.typeId}: ${res.errorMessage ?? res.errorCode}`,
      false,
    );
  }
  const added: EnemyState[] = res.spawnedEnemies.map((rec) => ({
    id: rec.id,
    typeId: rec.typeId,
    zoneId: rec.zoneId,
    health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
    ...(rec.typeId === "necromancer" ? { entrySpawnZoneId: rec.zoneId } : {}),
  }));
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: res.state,
    enemies: [...state.match.enemies, ...added],
  };
  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  };
  return buildSpawnEnemyResult(
    nextState,
    options.typeId,
    options.zoneId,
    added,
    res.extraActivationTriggered,
  );
}

export function debugRemoveEnemy(state: SoloMatchState, enemyId: string): DebugStepSummary {
  const existing = state.match.enemies.find((e) => e.id === enemyId);
  if (!existing) {
    return emptyResult(state, `Inimigo "${enemyId}" não encontrado no tabuleiro.`, false);
  }
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: returnSpawnedEnemyToReserve(state.match.spawning, enemyId),
    enemies: state.match.enemies.filter((e) => e.id !== enemyId),
  };
  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  };
  return emptyResult(
    nextState,
    `${getEnemyTypeLabelPt(existing.typeId)} (${enemyId}) devolvido à reserva.`,
    true,
    [
      {
        id: nextEventId("remove"),
        category: "sandbox",
        title: `Inimigo removido (${getEnemyTypeLabelPt(existing.typeId)})`,
        detail: `${enemyId} devolvido à reserva da zona ${existing.zoneId}.`,
        zoneId: existing.zoneId,
        enemyId,
      },
    ],
  );
}

export function debugClearEnemiesInZone(state: SoloMatchState, zoneId: ZoneId): DebugStepSummary {
  const targets = state.match.enemies.filter((e) => e.health > 0 && e.zoneId === zoneId);
  if (targets.length === 0) {
    return emptyResult(state, `Nenhum zumbi vivo na zona ${zoneId}.`, true);
  }
  let nextSpawning = state.match.spawning;
  const removedIds = new Set<string>();
  for (const enemy of targets) {
    nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, enemy.id);
    removedIds.add(enemy.id);
  }
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: nextSpawning,
    enemies: state.match.enemies.filter((e) => !removedIds.has(e.id)),
  };
  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  };
  return emptyResult(
    nextState,
    `${targets.length} zumbi(s) removido(s) da zona ${zoneId} e devolvido(s) à reserva.`,
    true,
    [
      {
        id: nextEventId("clear-zone"),
        category: "sandbox",
        title: `Zona ${zoneId} limpa (${targets.length})`,
        detail: `${targets.length} zumbi(s) devolvido(s) à reserva.`,
        zoneId,
      },
    ],
  );
}
