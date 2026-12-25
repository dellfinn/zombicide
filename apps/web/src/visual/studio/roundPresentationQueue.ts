import type { DangerLevel } from "../../../../../packages/engine/characters/index.ts";
import {
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  type DebugDrawnCardView,
} from "../../../../../packages/engine/singleplayer/index.ts";
import type { ZombieSpawnCard } from "../../../../../packages/engine/spawning/index.ts";
import { appendAttackItems, appendMovementItems } from "./roundPresentationCombat.ts";
import type {
  BuildPresentationInput,
  PresentationSpawnCardData,
  RoundPresentationItem,
  SpawnSilhouetteKind,
} from "./roundPresentationTypes.ts";

export {
  DEFAULT_MOVEMENT_CLUSTER_MAX_SPAN,
  DEFAULT_MOVEMENT_CLUSTER_RADIUS,
  clusterMovementRecords,
} from "./roundPresentationClusters.ts";
export {
  AUTO_ADVANCE_MS,
  SPAWN_REVEAL_DELAY_MS,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
  resolveAutoDelayMs,
} from "./roundPresentationState.ts";
export type {
  BuildPresentationInput,
  PresentationEnemyState,
  PresentationSpawnCardData,
  PresentationZonePosition,
  RoundPresentationItem,
  SpawnSilhouetteKind,
  ZombieMovementWave,
} from "./roundPresentationTypes.ts";

function isSpawnSilhouetteKind(value: string): value is SpawnSilhouetteKind {
  return (
    value === "walker" ||
    value === "runner" ||
    value === "fatty" ||
    value === "abomination" ||
    value === "necromancer"
  );
}

function resolveRowEnemy(card: ZombieSpawnCard, level: DangerLevel): SpawnSilhouetteKind | null {
  const eff = card.levels[level];
  if (eff.kind === "spawn" || eff.kind === "extra_activation") {
    return isSpawnSilhouetteKind(eff.enemyTypeId) ? eff.enemyTypeId : null;
  }
  return eff.kind === "necromancer" ? "necromancer" : null;
}

const CARD_CATEGORY_TITLES: Readonly<Record<ZombieSpawnCard["category"], string>> = {
  extra_activation: "QUANDO PARECIA QUE NÃO PODIA PIORAR!",
  double_spawn: "ENTRADA EM DOBRO!",
  necromancer: "APARIÇÃO DO NECROMANTE!",
  standard: "INVASÃO DE ZUMBIS",
};

function toSpawnCardData(card: ZombieSpawnCard): PresentationSpawnCardData {
  return {
    cardCode: card.id,
    title: CARD_CATEGORY_TITLES[card.category],
    rows: {
      blue: formatZombieCardEffect(card, "blue"),
      yellow: formatZombieCardEffect(card, "yellow"),
      orange: formatZombieCardEffect(card, "orange"),
      red: formatZombieCardEffect(card, "red"),
    },
    rowEnemies: {
      blue: resolveRowEnemy(card, "blue"),
      yellow: resolveRowEnemy(card, "yellow"),
      orange: resolveRowEnemy(card, "orange"),
      red: resolveRowEnemy(card, "red"),
    },
  };
}

function collectDoubleSpawnFollowups(
  drawn: readonly DebugDrawnCardView[],
  startIdx: number,
  totalMultiplier: 2 | 4,
) {
  const followCards: PresentationSpawnCardData[] = [];
  const collectedEnemyIds: string[] = [];
  let targetZone: string | null = null;
  let activeLevel = drawn[startIdx]?.dangerLevel ?? "blue";
  let i = startIdx;
  while (
    i < drawn.length &&
    followCards.length < totalMultiplier &&
    drawn[i].card.category !== "double_spawn"
  ) {
    const nextEntry = drawn[i];
    if (targetZone !== null && nextEntry.zoneId !== targetZone) break;
    targetZone = nextEntry.zoneId;
    activeLevel = nextEntry.dangerLevel;
    followCards.push(toSpawnCardData(nextEntry.card));
    for (const eid of nextEntry.spawnedEnemyIds ?? []) collectedEnemyIds.push(eid);
    i += 1;
  }
  return { nextIdx: i, followCards, collectedEnemyIds, targetZone, activeLevel };
}

function consumeDoubleSpawnGroup(
  drawn: readonly DebugDrawnCardView[],
  startIndex: number,
  items: RoundPresentationItem[],
  nextId: (prefix: string) => string,
): number {
  let i = startIndex;
  const doubleEntries: DebugDrawnCardView[] = [];
  while (i < drawn.length && drawn[i].card.category === "double_spawn") {
    doubleEntries.push(drawn[i]);
    i += 1;
  }
  const totalMultiplier: 2 | 4 = doubleEntries.length >= 2 ? 4 : 2;
  doubleEntries.forEach((dblEntry, idx) => {
    items.push({
      id: nextId("double-origin"),
      kind: "spawn_card",
      zoneId: dblEntry.zoneId,
      activeLevel: dblEntry.dangerLevel,
      zoneLabel: `Zona ${dblEntry.zoneId}`,
      cards: [toSpawnCardData(dblEntry.card)],
      multiplier: idx >= 1 ? 4 : 2,
      doubleSpawnStage: "origin",
      revealedEnemyIds: [],
    });
  });
  const follow = collectDoubleSpawnFollowups(drawn, i, totalMultiplier);
  if (follow.followCards.length > 0 && follow.targetZone !== null && follow.targetZone.length > 0) {
    items.push({
      id: nextId("double-target"),
      kind: "spawn_card",
      zoneId: follow.targetZone,
      activeLevel: follow.activeLevel,
      zoneLabel: `Zona ${follow.targetZone}`,
      cards: follow.followCards,
      multiplier: totalMultiplier,
      doubleSpawnStage: "target",
      revealedEnemyIds: [...new Set(follow.collectedEnemyIds)],
    });
  }
  return follow.nextIdx;
}

function appendNecromancerItem(
  items: RoundPresentationItem[],
  entry: DebugDrawnCardView,
  nextEntry: DebugDrawnCardView | undefined,
  activeNecromancersCount: number | undefined,
  nextId: (prefix: string) => string,
): number {
  const hasInlineEscort = nextEntry !== undefined && nextEntry.zoneId === entry.zoneId;
  const escortText =
    nextEntry !== undefined
      ? `${nextEntry.card.id}: ${nextEntry.effectSummary}`
      : "1 carta imediata na Zona de Spawn do Necromante";
  const revealed = [
    ...(entry.spawnedEnemyIds ?? []),
    ...(hasInlineEscort ? (nextEntry.spawnedEnemyIds ?? []) : []),
  ];
  items.push({
    id: nextId("necro"),
    kind: "necromancer",
    zoneId: entry.zoneId,
    zoneLabel: `Zona ${entry.zoneId}`,
    bonusEscortText: escortText,
    activeNecromancersCount: Math.max(1, activeNecromancersCount ?? 1),
    revealedEnemyIds: [...new Set(revealed)],
  });
  return hasInlineEscort ? 2 : 1;
}

function appendExtraActivationOrSpawnCard(
  items: RoundPresentationItem[],
  entry: DebugDrawnCardView,
  nextId: (prefix: string) => string,
): void {
  const effect = entry.card.levels[entry.dangerLevel];
  if (effect.kind === "extra_activation") {
    items.push({
      id: nextId("extra-card"),
      kind: "extra_activation",
      zoneId: entry.zoneId,
      zombieTypeLabel: `${getEnemyTypeLabelPt(effect.enemyTypeId)}s`,
      reason: `Carta ${entry.card.id} (${entry.dangerLevel.toUpperCase()}): todos os ${getEnemyTypeLabelPt(effect.enemyTypeId)}s no tabuleiro ativam novamente!`,
    });
    return;
  }
  items.push({
    id: nextId("spawn-blue"),
    kind: "spawn_card",
    zoneId: entry.zoneId,
    activeLevel: entry.dangerLevel,
    zoneLabel: `Zona ${entry.zoneId}`,
    cards: [toSpawnCardData(entry.card)],
    multiplier: 1,
    revealedEnemyIds: [...(entry.spawnedEnemyIds ?? [])],
  });
}

function appendDrawnCardItems(
  items: RoundPresentationItem[],
  drawn: readonly DebugDrawnCardView[],
  activeNecromancersCount: number | undefined,
  nextId: (prefix: string) => string,
): void {
  let i = 0;
  while (i < drawn.length) {
    const entry = drawn[i];
    if (entry.card.category === "double_spawn") {
      i = consumeDoubleSpawnGroup(drawn, i, items, nextId);
    } else if (entry.card.category === "necromancer") {
      i += appendNecromancerItem(items, entry, drawn[i + 1], activeNecromancersCount, nextId);
    } else if (entry.card.category === "extra_activation") {
      appendExtraActivationOrSpawnCard(items, entry, nextId);
      i += 1;
    } else {
      items.push({
        id: nextId("spawn"),
        kind: "spawn_card",
        zoneId: entry.zoneId,
        activeLevel: entry.dangerLevel,
        zoneLabel: `Zona ${entry.zoneId}`,
        cards: [toSpawnCardData(entry.card)],
        multiplier: 1,
        revealedEnemyIds: [...(entry.spawnedEnemyIds ?? [])],
      });
      i += 1;
    }
  }
}

function numberSpawnSteps(
  items: readonly RoundPresentationItem[],
): readonly RoundPresentationItem[] {
  const spawnStepsTotal = items.filter(
    (it) => it.kind === "spawn_card" || it.kind === "necromancer",
  ).length;
  if (spawnStepsTotal === 0) return items;
  let spawnStepCounter = 0;
  return items.map((item) => {
    if (item.kind !== "spawn_card" && item.kind !== "necromancer") return item;
    spawnStepCounter += 1;
    return { ...item, spawnStepIndex: spawnStepCounter, spawnStepTotal: spawnStepsTotal };
  });
}

export function buildRoundPresentationQueue(
  input: BuildPresentationInput,
): readonly RoundPresentationItem[] {
  const items: RoundPresentationItem[] = [];
  let seq = 0;
  const nextId = (prefix: string) => {
    seq += 1;
    return `${prefix}-${seq}-${Date.now()}`;
  };

  const allAttacks = input.enemyAttacks ?? [];
  const allMoves = input.enemyMoves ?? [];
  const mainAttacks = allAttacks.filter((atk) => atk.extraActivation !== true);
  const extraAttacks = allAttacks.filter((atk) => atk.extraActivation === true);
  const mainMoves = allMoves.filter((mv) => mv.extraActivation !== true);
  const extraMoves = allMoves.filter((mv) => mv.extraActivation === true);

  const clusterOptions =
    input.zonePositionsById !== undefined
      ? {
          zonePositionsById: input.zonePositionsById,
          ...(input.movementClusterRadius !== undefined
            ? { clusterRadius: input.movementClusterRadius }
            : {}),
          ...(input.movementClusterMaxSpan !== undefined
            ? { maxSpan: input.movementClusterMaxSpan }
            : {}),
        }
      : undefined;

  appendAttackItems(items, mainAttacks, input.survivorNamesById, nextId);
  appendMovementItems(items, mainMoves, nextId, clusterOptions);
  appendDrawnCardItems(items, input.drawnCards ?? [], input.activeNecromancersCount, nextId);

  const existingExtraCount = items.filter((it) => it.kind === "extra_activation").length;
  if (existingExtraCount === 0 && (input.extraActivations?.length ?? 0) > 0) {
    for (const typeId of input.extraActivations ?? []) {
      items.push({
        id: nextId("extra-pool"),
        kind: "extra_activation",
        zombieTypeLabel: `${getEnemyTypeLabelPt(typeId)}s`,
        reason: `Ativação extra disparada para todos os ${getEnemyTypeLabelPt(typeId)}s no tabuleiro.`,
      });
    }
  }

  appendAttackItems(items, extraAttacks, input.survivorNamesById, nextId);
  appendMovementItems(items, extraMoves, nextId, clusterOptions);

  return numberSpawnSteps(items);
}
