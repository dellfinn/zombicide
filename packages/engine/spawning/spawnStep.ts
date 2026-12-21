/* oxlint-disable max-lines, max-lines-per-function -- orquestrador determinístico do Step 2 Spawn (Double Spawn, wrap-around, Necromancer e Building Spawn) */
import { compareIds } from "../navigation/index.ts";
import type { NavigationGraph, ZoneId } from "../navigation/types.ts";
import type { RandomSource } from "../random/index.ts";
import {
  drawZombieCard,
  type DangerLevel,
  type ZombieDeckState,
  type ZombieSpawnCard,
} from "./deck.ts";
import {
  applySevenPlusSurvivorsScaling,
  spawnNecromancer,
  type BoardSpawnToken,
  type SpawnTokenColor,
} from "./necromancer.ts";
import { resolveSpawn } from "./spawning.ts";
import type { EnemyTypeId, SpawnedEnemyRecord, SpawnState } from "./types.ts";

export interface SpawnStepState {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
}

export interface SpawnStepOptions {
  readonly dangerLevel: DangerLevel;
  readonly random?: RandomSource;
  /** Cores de Colored Spawn Zones já desbloqueadas (ex.: ['blue', 'green']). */
  readonly unlockedColors?: readonly SpawnTokenColor[];
  /** Número de sobreviventes na partida (aplica regra de 7+ sobreviventes da p. 37/56 se >= 7). */
  readonly survivorCount?: number;
  /** Se true (padrão), empilha tokens extras automaticamente quando survivorCount >= 7 e ainda não escalado. */
  readonly applySevenPlusScaling?: boolean;
  /** Habilita modo Necromancer Cabals (múltiplos Necromantes se houver miniaturas na reserva). */
  readonly allowMultipleNecromancers?: boolean;
}

export interface DrawnSpawnCardRecord {
  readonly zoneId: ZoneId;
  readonly tokenId?: string;
  readonly cardId: string;
  readonly category: ZombieSpawnCard["category"];
  readonly wrapAroundPass: boolean;
  readonly reshuffledBeforeDraw: boolean;
}

export interface ExtraActivationNotice {
  readonly enemyTypeId: EnemyTypeId;
  readonly reason: "EXTRA_ACTIVATION_CARD" | "STOCK_EXHAUSTED" | "NECROMANCER_DUPLICATE_CARD";
  readonly cardId?: string;
  readonly zoneId: ZoneId;
}

export type SpawnStepEvent =
  | {
      readonly type: "CARD_DRAWN";
      readonly zoneId: ZoneId;
      readonly cardId: string;
      readonly category: ZombieSpawnCard["category"];
      readonly reshuffled: boolean;
      readonly wrapAroundPass: boolean;
    }
  | {
      readonly type: "ZOMBIES_SPAWNED";
      readonly zoneId: ZoneId;
      readonly cardId: string;
      readonly enemyTypeId: EnemyTypeId;
      readonly count: number;
      readonly enemyIds: readonly string[];
    }
  | {
      readonly type: "EXTRA_ACTIVATION_IGNORED_BLUE";
      readonly zoneId: ZoneId;
      readonly cardId: string;
    }
  | {
      readonly type: "EXTRA_ACTIVATION_TRIGGERED";
      readonly zoneId: ZoneId;
      readonly enemyTypeId: EnemyTypeId;
      readonly reason: "EXTRA_ACTIVATION_CARD" | "STOCK_EXHAUSTED" | "NECROMANCER_DUPLICATE_CARD";
      readonly cardId?: string;
    }
  | {
      readonly type: "DOUBLE_SPAWN_QUEUED";
      readonly fromZoneId: ZoneId;
      readonly nextZoneId: ZoneId;
      readonly multiplierCards: number;
      readonly wrappedAround: boolean;
    }
  | {
      readonly type: "NECROMANCER_SPAWNED";
      readonly zoneId: ZoneId;
      readonly enemyId: string;
      readonly tokenId: string;
      readonly immediateCardId: string | null;
    }
  | {
      readonly type: "VAULT_SKIPPED";
      readonly zoneId: ZoneId;
    };

export interface SpawnStepResult {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly resolvedZoneOrder: readonly ZoneId[];
  readonly drawnCards: readonly DrawnSpawnCardRecord[];
  readonly spawnedEnemies: readonly SpawnedEnemyRecord[];
  readonly spawnedNecromancers: readonly SpawnedEnemyRecord[];
  readonly extraActivations: readonly ExtraActivationNotice[];
  readonly wrappedAround: boolean;
  readonly events: readonly SpawnStepEvent[];
}

export type BuildingRoomSpec =
  | ZoneId
  | {
      readonly id: ZoneId;
      readonly kind?: string;
      readonly category?: string;
    };

export interface BuildingSpawnState {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens?: readonly BoardSpawnToken[];
}

export interface BuildingSpawnOptions {
  readonly dangerLevel?: DangerLevel;
  readonly random?: RandomSource;
  readonly graph?: NavigationGraph;
  readonly zoneKinds?: Readonly<Record<ZoneId, string>>;
  readonly allowMultipleNecromancers?: boolean;
}

export interface BuildingSpawnResult extends SpawnStepResult {
  readonly skippedVaultZoneIds: readonly ZoneId[];
}

interface SpawnSlot {
  readonly zoneId: ZoneId;
  readonly tokenId?: string;
}

function resolveSpawnSequence(params: {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly slots: readonly SpawnSlot[];
  readonly dangerLevel: DangerLevel;
  readonly random?: RandomSource;
  readonly allowMultipleNecromancers?: boolean;
}): SpawnStepResult {
  let spawnState = params.spawnState;
  let deck = params.deck;
  let spawnTokens = [...params.spawnTokens];

  const resolvedZoneOrder: ZoneId[] = [];
  const drawnCards: DrawnSpawnCardRecord[] = [];
  const spawnedEnemies: SpawnedEnemyRecord[] = [];
  const spawnedNecromancers: SpawnedEnemyRecord[] = [];
  const extraActivations: ExtraActivationNotice[] = [];
  const events: SpawnStepEvent[] = [];
  let wrappedAround = false;

  if (params.slots.length === 0) {
    return {
      spawnState,
      deck,
      spawnTokens,
      resolvedZoneOrder,
      drawnCards,
      spawnedEnemies,
      spawnedNecromancers,
      extraActivations,
      wrappedAround,
      events,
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
    const batch: Array<{ readonly card: ZombieSpawnCard; readonly reshuffled: boolean }> = [];
    for (let i = 0; i < cardsToDraw; i++) {
      const draw = drawZombieCard(deck, params.random);
      deck = draw.deck;
      batch.push({ card: draw.card, reshuffled: draw.reshuffled });
      drawnCards.push({
        zoneId: slot.zoneId,
        ...(slot.tokenId !== undefined ? { tokenId: slot.tokenId } : {}),
        cardId: draw.card.id,
        category: draw.card.category,
        wrapAroundPass: isWrapPass,
        reshuffledBeforeDraw: draw.reshuffled,
      });
      events.push({
        type: "CARD_DRAWN",
        zoneId: slot.zoneId,
        cardId: draw.card.id,
        category: draw.card.category,
        reshuffled: draw.reshuffled,
        wrapAroundPass: isWrapPass,
      });
    }

    const nonDoubleCards = batch.filter((b) => b.card.category !== "double_spawn");
    const doubleSpawnCount = batch.length - nonDoubleCards.length;

    // Resolve primeiro as cartas não-Double Spawn na ordem de compra
    for (const { card } of nonDoubleCards) {
      const effect = card.levels[params.dangerLevel];

      if (card.category === "extra_activation") {
        if (params.dangerLevel === "blue" || effect.kind === "none") {
          events.push({
            type: "EXTRA_ACTIVATION_IGNORED_BLUE",
            zoneId: slot.zoneId,
            cardId: card.id,
          });
        } else if (effect.kind === "extra_activation") {
          extraActivations.push({
            enemyTypeId: effect.enemyTypeId,
            reason: "EXTRA_ACTIVATION_CARD",
            cardId: card.id,
            zoneId: slot.zoneId,
          });
          events.push({
            type: "EXTRA_ACTIVATION_TRIGGERED",
            zoneId: slot.zoneId,
            enemyTypeId: effect.enemyTypeId,
            reason: "EXTRA_ACTIVATION_CARD",
            cardId: card.id,
          });
        }
        continue;
      }

      if (card.category === "necromancer" || effect.kind === "necromancer") {
        const necroRes = spawnNecromancer({
          spawnState,
          deck,
          spawnTokens,
          zoneId: slot.zoneId,
          dangerLevel: params.dangerLevel,
          random: params.random,
          allowMultipleNecromancers: params.allowMultipleNecromancers,
        });
        spawnState = necroRes.spawnState;
        deck = necroRes.deck;
        spawnTokens = [...necroRes.spawnTokens];

        if (necroRes.spawnedNecromancer && necroRes.createdToken) {
          spawnedNecromancers.push(necroRes.spawnedNecromancer);
          spawnedEnemies.push(necroRes.spawnedNecromancer);
          events.push({
            type: "NECROMANCER_SPAWNED",
            zoneId: slot.zoneId,
            enemyId: necroRes.spawnedNecromancer.id,
            tokenId: necroRes.createdToken.id,
            immediateCardId: necroRes.immediateDrawnCardId,
          });
        }

        if (necroRes.immediateSpawnedEnemies.length > 0) {
          spawnedEnemies.push(...necroRes.immediateSpawnedEnemies);
          events.push({
            type: "ZOMBIES_SPAWNED",
            zoneId: slot.zoneId,
            cardId: necroRes.immediateDrawnCardId ?? card.id,
            enemyTypeId: necroRes.immediateSpawnedEnemies[0].typeId,
            count: necroRes.immediateSpawnedEnemies.length,
            enemyIds: necroRes.immediateSpawnedEnemies.map((e) => e.id),
          });
        }

        for (const extraType of necroRes.extraActivationTypes) {
          const reason =
            extraType === "necromancer" ? "NECROMANCER_DUPLICATE_CARD" : "STOCK_EXHAUSTED";
          extraActivations.push({
            enemyTypeId: extraType,
            reason,
            cardId: card.id,
            zoneId: slot.zoneId,
          });
          events.push({
            type: "EXTRA_ACTIVATION_TRIGGERED",
            zoneId: slot.zoneId,
            enemyTypeId: extraType,
            reason,
            cardId: card.id,
          });
        }
        continue;
      }

      if (effect.kind === "spawn" && effect.count > 0) {
        const res = resolveSpawn(spawnState, {
          typeId: effect.enemyTypeId,
          zoneId: slot.zoneId,
          count: effect.count,
          exhaustionPolicy: "partial_and_extra_activation",
        });
        if (!res.ok) continue;
        spawnState = res.state;
        if (res.spawnedEnemies.length > 0) {
          spawnedEnemies.push(...res.spawnedEnemies);
          events.push({
            type: "ZOMBIES_SPAWNED",
            zoneId: slot.zoneId,
            cardId: card.id,
            enemyTypeId: effect.enemyTypeId,
            count: res.spawnedEnemies.length,
            enemyIds: res.spawnedEnemies.map((e) => e.id),
          });
        }
        if (res.extraActivationTriggered) {
          extraActivations.push({
            enemyTypeId: effect.enemyTypeId,
            reason: "STOCK_EXHAUSTED",
            cardId: card.id,
            zoneId: slot.zoneId,
          });
          events.push({
            type: "EXTRA_ACTIVATION_TRIGGERED",
            zoneId: slot.zoneId,
            enemyTypeId: effect.enemyTypeId,
            reason: "STOCK_EXHAUSTED",
            cardId: card.id,
          });
        }
      }
    }

    // Aplica Double Spawn encadeado (1 Double Spawn → 2×, 2 Double Spawns → 4×, etc.) e wrap-around
    if (doubleSpawnCount > 0) {
      const nextCards = doubleSpawnCount * 2;
      const isLastSlot = slotIdx + 1 >= params.slots.length;
      const nextSlotIdx = isLastSlot ? 0 : slotIdx + 1;
      if (isLastSlot) {
        wrappedAround = true;
        normalPassDone = true;
      }
      events.push({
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
    spawnState,
    deck,
    spawnTokens,
    resolvedZoneOrder,
    drawnCards,
    spawnedEnemies,
    spawnedNecromancers,
    extraActivations,
    wrappedAround,
    events,
  };
}

/**
 * Resolve o Step 2 — Spawn da Fase dos Zumbis (Manual pp. 25–28, 37, 56):
 * - Percorre Spawn Zones ativas em ordem horária (respeitando Colored Spawn Zones desbloqueadas).
 * - Suporta Double Spawn encadeado (2× → 4× → ...) e wrap-around para a 1ª Spawn Zone.
 * - Suporta escala para 7+ sobreviventes (p. 37).
 * - Reembaralha automaticamente o descarte quando a pilha de compras esvazia.
 */
export function resolveSpawnStep(
  state: SpawnStepState,
  options: SpawnStepOptions,
): SpawnStepResult {
  const unlockedSet = new Set<SpawnTokenColor>(options.unlockedColors ?? []);

  let workingTokens: readonly BoardSpawnToken[] = state.spawnTokens;
  const shouldScale7Plus =
    options.survivorCount !== undefined &&
    options.survivorCount >= 7 &&
    options.applySevenPlusScaling !== false &&
    !workingTokens.some((t) => t.id.startsWith("spawn-extra-7p-"));

  if (shouldScale7Plus) {
    workingTokens = applySevenPlusSurvivorsScaling(workingTokens, options.survivorCount);
  }

  const activeTokens = workingTokens.filter((token) => {
    if (token.kind === "colored") {
      return token.active || unlockedSet.has(token.color);
    }
    return token.active;
  });
  Array.prototype.sort.call(activeTokens, (a: BoardSpawnToken, b: BoardSpawnToken) => {
    if (a.clockwiseOrder !== b.clockwiseOrder) {
      return a.clockwiseOrder - b.clockwiseOrder;
    }
    return compareIds(a.id, b.id);
  });

  const slots: SpawnSlot[] = activeTokens.map((t) => ({
    zoneId: t.zoneId,
    tokenId: t.id,
  }));

  return resolveSpawnSequence({
    spawnState: state.spawnState,
    deck: state.deck,
    spawnTokens: workingTokens,
    slots,
    dangerLevel: options.dangerLevel,
    random: options.random,
    allowMultipleNecromancers: options.allowMultipleNecromancers,
  });
}

/**
 * Resolve o Spawn de Prédio ao abrir um edifício fechado pela primeira vez (Manual p. 20, 36):
 * - Compra 1 carta do baralho oficial de zumbis por sala na ordem escolhida pelo jogador (sem `1d6`).
 * - Ignora zonas do tipo `'vault'` (Cofres nunca recebem spawn de prédio).
 * - Aplica normalmente Double Spawn (encadeado e wrap-around), Extra Activation e Necromante.
 */
export function resolveBuildingSpawn(
  state: BuildingSpawnState,
  roomZoneIdsInPlayerOrder: readonly BuildingRoomSpec[],
  options: BuildingSpawnOptions = {},
): BuildingSpawnResult {
  const skippedVaultZoneIds: ZoneId[] = [];
  const vaultEvents: SpawnStepEvent[] = [];
  const slots: SpawnSlot[] = [];

  for (const room of roomZoneIdsInPlayerOrder) {
    const zoneId = typeof room === "string" ? room : room.id;
    const explicitKind =
      typeof room === "string"
        ? (options.zoneKinds?.[zoneId] ?? options.graph?.zones[zoneId]?.category)
        : (room.kind ??
          room.category ??
          options.zoneKinds?.[zoneId] ??
          options.graph?.zones[zoneId]?.category);

    if (explicitKind === "vault") {
      skippedVaultZoneIds.push(zoneId);
      vaultEvents.push({ type: "VAULT_SKIPPED", zoneId });
      continue;
    }

    slots.push({ zoneId });
  }

  const baseResult = resolveSpawnSequence({
    spawnState: state.spawnState,
    deck: state.deck,
    spawnTokens: state.spawnTokens ?? [],
    slots,
    dangerLevel: options.dangerLevel ?? "blue",
    random: options.random,
    allowMultipleNecromancers: options.allowMultipleNecromancers,
  });

  return {
    ...baseResult,
    skippedVaultZoneIds,
    events: [...vaultEvents, ...baseResult.events],
  };
}
