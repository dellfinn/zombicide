import type { ZoneId } from "../../navigation/types.ts";
import type { RandomSource } from "../../random/index.ts";
import {
  drawZombieCard,
  type DangerLevel,
  type ZombieDeckState,
  type ZombieSpawnCard,
} from "../deck.ts";
import { spawnNecromancer, type BoardSpawnToken } from "../necromancer.ts";
import { resolveSpawn } from "../spawning.ts";
import type { SpawnedEnemyRecord, SpawnState } from "../types.ts";
import type {
  DrawnSpawnCardRecord,
  ExtraActivationNotice,
  SpawnSlot,
  SpawnStepEvent,
  SpawnStepResult,
} from "./spawnTypes.ts";

interface MutableSpawnSequenceContext {
  spawnState: SpawnState;
  deck: ZombieDeckState;
  spawnTokens: BoardSpawnToken[];
  readonly drawnCards: DrawnSpawnCardRecord[];
  readonly spawnedEnemies: SpawnedEnemyRecord[];
  readonly spawnedNecromancers: SpawnedEnemyRecord[];
  readonly extraActivations: ExtraActivationNotice[];
  readonly events: SpawnStepEvent[];
}

export function drawCardsForSlot(params: {
  readonly deck: ZombieDeckState;
  readonly slot: SpawnSlot;
  readonly count: number;
  readonly isWrapPass: boolean;
  readonly random?: RandomSource;
}): {
  readonly deck: ZombieDeckState;
  readonly nonDoubleCards: readonly ZombieSpawnCard[];
  readonly doubleSpawnCount: number;
  readonly drawnCards: readonly DrawnSpawnCardRecord[];
  readonly events: readonly SpawnStepEvent[];
} {
  let deck = params.deck;
  const nonDoubleCards: ZombieSpawnCard[] = [];
  const drawnCards: DrawnSpawnCardRecord[] = [];
  const events: SpawnStepEvent[] = [];
  let doubleSpawnCount = 0;

  for (let i = 0; i < params.count; i++) {
    const draw = drawZombieCard(deck, params.random);
    deck = draw.deck;
    if (draw.card.category === "double_spawn") {
      doubleSpawnCount += 1;
    } else {
      nonDoubleCards.push(draw.card);
    }
    drawnCards.push({
      zoneId: params.slot.zoneId,
      ...(params.slot.tokenId !== undefined ? { tokenId: params.slot.tokenId } : {}),
      cardId: draw.card.id,
      category: draw.card.category,
      wrapAroundPass: params.isWrapPass,
      reshuffledBeforeDraw: draw.reshuffled,
    });
    events.push({
      type: "CARD_DRAWN",
      zoneId: params.slot.zoneId,
      cardId: draw.card.id,
      category: draw.card.category,
      reshuffled: draw.reshuffled,
      wrapAroundPass: params.isWrapPass,
    });
  }

  return { deck, nonDoubleCards, doubleSpawnCount, drawnCards, events };
}

export function applyExtraActivationCard(
  ctx: MutableSpawnSequenceContext,
  card: ZombieSpawnCard,
  zoneId: ZoneId,
  dangerLevel: DangerLevel,
): void {
  const effect = card.levels[dangerLevel];
  if (dangerLevel === "blue" || effect.kind === "none") {
    ctx.events.push({
      type: "EXTRA_ACTIVATION_IGNORED_BLUE",
      zoneId,
      cardId: card.id,
    });
    return;
  }
  if (effect.kind === "extra_activation") {
    ctx.extraActivations.push({
      enemyTypeId: effect.enemyTypeId,
      reason: "EXTRA_ACTIVATION_CARD",
      cardId: card.id,
      zoneId,
    });
    ctx.events.push({
      type: "EXTRA_ACTIVATION_TRIGGERED",
      zoneId,
      enemyTypeId: effect.enemyTypeId,
      reason: "EXTRA_ACTIVATION_CARD",
      cardId: card.id,
    });
  }
}

export function applyNecromancerCard(
  ctx: MutableSpawnSequenceContext,
  card: ZombieSpawnCard,
  zoneId: ZoneId,
  dangerLevel: DangerLevel,
  random?: RandomSource,
  allowMultipleNecromancers?: boolean,
): void {
  const necroRes = spawnNecromancer({
    spawnState: ctx.spawnState,
    deck: ctx.deck,
    spawnTokens: ctx.spawnTokens,
    zoneId,
    dangerLevel,
    random,
    allowMultipleNecromancers,
  });
  ctx.spawnState = necroRes.spawnState;
  ctx.deck = necroRes.deck;
  ctx.spawnTokens = [...necroRes.spawnTokens];

  if (necroRes.spawnedNecromancer && necroRes.createdToken) {
    ctx.spawnedNecromancers.push(necroRes.spawnedNecromancer);
    ctx.spawnedEnemies.push(necroRes.spawnedNecromancer);
    ctx.events.push({
      type: "NECROMANCER_SPAWNED",
      zoneId,
      enemyId: necroRes.spawnedNecromancer.id,
      tokenId: necroRes.createdToken.id,
      immediateCardId: necroRes.immediateDrawnCardId,
    });
  }

  if (necroRes.immediateSpawnedEnemies.length > 0) {
    ctx.spawnedEnemies.push(...necroRes.immediateSpawnedEnemies);
    ctx.events.push({
      type: "ZOMBIES_SPAWNED",
      zoneId,
      cardId: necroRes.immediateDrawnCardId ?? card.id,
      enemyTypeId: necroRes.immediateSpawnedEnemies[0].typeId,
      count: necroRes.immediateSpawnedEnemies.length,
      enemyIds: necroRes.immediateSpawnedEnemies.map((e) => e.id),
    });
  }

  for (const extraType of necroRes.extraActivationTypes) {
    const reason = extraType === "necromancer" ? "NECROMANCER_DUPLICATE_CARD" : "STOCK_EXHAUSTED";
    ctx.extraActivations.push({
      enemyTypeId: extraType,
      reason,
      cardId: card.id,
      zoneId,
    });
    ctx.events.push({
      type: "EXTRA_ACTIVATION_TRIGGERED",
      zoneId,
      enemyTypeId: extraType,
      reason,
      cardId: card.id,
    });
  }
}

export function applyStandardSpawnCard(
  ctx: MutableSpawnSequenceContext,
  card: ZombieSpawnCard,
  zoneId: ZoneId,
  dangerLevel: DangerLevel,
): void {
  const effect = card.levels[dangerLevel];
  if (effect.kind !== "spawn" || effect.count <= 0) return;

  const res = resolveSpawn(ctx.spawnState, {
    typeId: effect.enemyTypeId,
    zoneId,
    count: effect.count,
    exhaustionPolicy: "partial_and_extra_activation",
  });
  if (!res.ok) return;

  ctx.spawnState = res.state;
  if (res.spawnedEnemies.length > 0) {
    ctx.spawnedEnemies.push(...res.spawnedEnemies);
    ctx.events.push({
      type: "ZOMBIES_SPAWNED",
      zoneId,
      cardId: card.id,
      enemyTypeId: effect.enemyTypeId,
      count: res.spawnedEnemies.length,
      enemyIds: res.spawnedEnemies.map((e) => e.id),
    });
  }
  if (res.extraActivationTriggered) {
    ctx.extraActivations.push({
      enemyTypeId: effect.enemyTypeId,
      reason: "STOCK_EXHAUSTED",
      cardId: card.id,
      zoneId,
    });
    ctx.events.push({
      type: "EXTRA_ACTIVATION_TRIGGERED",
      zoneId,
      enemyTypeId: effect.enemyTypeId,
      reason: "STOCK_EXHAUSTED",
      cardId: card.id,
    });
  }
}

export function resolveSpawnSequence(params: {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly slots: readonly SpawnSlot[];
  readonly dangerLevel: DangerLevel;
  readonly random?: RandomSource;
  readonly allowMultipleNecromancers?: boolean;
}): SpawnStepResult {
  const ctx: MutableSpawnSequenceContext = {
    spawnState: params.spawnState,
    deck: params.deck,
    spawnTokens: [...params.spawnTokens],
    drawnCards: [],
    spawnedEnemies: [],
    spawnedNecromancers: [],
    extraActivations: [],
    events: [],
  };
  const resolvedZoneOrder: ZoneId[] = [];
  let wrappedAround = false;

  if (params.slots.length === 0) {
    return {
      spawnState: ctx.spawnState,
      deck: ctx.deck,
      spawnTokens: ctx.spawnTokens,
      resolvedZoneOrder,
      drawnCards: ctx.drawnCards,
      spawnedEnemies: ctx.spawnedEnemies,
      spawnedNecromancers: ctx.spawnedNecromancers,
      extraActivations: ctx.extraActivations,
      wrappedAround,
      events: ctx.events,
    };
  }

  let slotIdx = 0;
  let cardsToDraw = 1;
  let normalPassDone = false;
  let iterations = 0;
  const maxIterations = Math.max(64, params.slots.length * 10);

  while (iterations < maxIterations) {
    iterations += 1;
    const slot = params.slots[slotIdx];
    const isWrapPass = normalPassDone;
    resolvedZoneOrder.push(slot.zoneId);

    // Compra todas as cartas da zona juntas (p. 26: em Double Spawn, resolve cartas padrão primeiro e depois Double Spawn)
    const slotDraw = drawCardsForSlot({
      deck: ctx.deck,
      slot,
      count: cardsToDraw,
      isWrapPass,
      random: params.random,
    });
    ctx.deck = slotDraw.deck;
    ctx.drawnCards.push(...slotDraw.drawnCards);
    ctx.events.push(...slotDraw.events);

    for (const card of slotDraw.nonDoubleCards) {
      const effect = card.levels[params.dangerLevel];
      if (card.category === "extra_activation") {
        applyExtraActivationCard(ctx, card, slot.zoneId, params.dangerLevel);
      } else if (card.category === "necromancer" || effect.kind === "necromancer") {
        applyNecromancerCard(
          ctx,
          card,
          slot.zoneId,
          params.dangerLevel,
          params.random,
          params.allowMultipleNecromancers,
        );
      } else {
        applyStandardSpawnCard(ctx, card, slot.zoneId, params.dangerLevel);
      }
    }

    // Aplica Double Spawn encadeado (1 Double Spawn → 2×, 2 Double Spawns → 4×, etc.) e wrap-around
    if (slotDraw.doubleSpawnCount > 0) {
      const nextCards = slotDraw.doubleSpawnCount * 2;
      const isLastSlot = slotIdx + 1 >= params.slots.length;
      const nextSlotIdx = isLastSlot ? 0 : slotIdx + 1;
      if (isLastSlot) {
        wrappedAround = true;
        normalPassDone = true;
      }
      ctx.events.push({
        type: "DOUBLE_SPAWN_QUEUED",
        fromZoneId: slot.zoneId,
        nextZoneId: params.slots[nextSlotIdx].zoneId,
        multiplierCards: nextCards,
        wrappedAround: isLastSlot,
      });
      slotIdx = nextSlotIdx;
      cardsToDraw = nextCards;
      continue;
    }

    // Sem Double Spawn pendente: avança para próxima zona da passagem normal ou encerra
    if (!normalPassDone && slotIdx + 1 < params.slots.length) {
      slotIdx += 1;
      cardsToDraw = 1;
    } else {
      break;
    }
  }

  return {
    spawnState: ctx.spawnState,
    deck: ctx.deck,
    spawnTokens: ctx.spawnTokens,
    resolvedZoneOrder,
    drawnCards: ctx.drawnCards,
    spawnedEnemies: ctx.spawnedEnemies,
    spawnedNecromancers: ctx.spawnedNecromancers,
    extraActivations: ctx.extraActivations,
    wrappedAround,
    events: ctx.events,
  };
}
