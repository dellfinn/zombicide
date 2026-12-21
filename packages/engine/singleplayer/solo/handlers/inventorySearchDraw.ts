import { getSurvivorSearchModifiers, type CharacterState } from "../../../characters/index.ts";
import type { EnemyState } from "../../../enemies/index.ts";
import {
  discardEquipmentCard,
  drawEquipmentCard,
  type ItemInstance,
} from "../../../equipment/index.ts";
import {
  getFreeCapacity,
  resolveSearchLoot,
  searchItem,
  type InventoryState,
} from "../../../inventory/index.ts";
import { createTrackedSeededRandom } from "../../../persistence/index.ts";
import { resolveSpawn, type SpawnState } from "../../../spawning/index.ts";
import type { SoloCommand, SoloMatchState } from "../../types.ts";
import { getBodyContextForCharacter, resolveItemDef } from "../weapons.ts";

export interface SearchLoopState {
  currentDeck: SoloMatchState["match"]["equipmentDeck"];
  currentInv: InventoryState;
  nextSpawning: SpawnState;
  readonly nextEnemies: EnemyState[];
  pendingLoot: SoloMatchState["pendingSearchLoot"];
  readonly foundNames: string[];
  ambushCount: number;
}

interface SearchStepOutcome {
  readonly stop: boolean;
  readonly error?: { readonly code: string; readonly message: string };
}

function spawnAmbushWalker(state: SoloMatchState, loop: SearchLoopState, actorZone: string): void {
  loop.ambushCount += 1;
  const walkerSpawn = resolveSpawn(loop.nextSpawning, {
    typeId: "walker",
    zoneId: actorZone,
    count: 1,
    exhaustionPolicy: "partial_and_extra_activation",
  });
  if (walkerSpawn.ok) {
    loop.nextSpawning = walkerSpawn.state;
    for (const rec of walkerSpawn.spawnedEnemies) {
      loop.nextEnemies.push({
        id: rec.id,
        typeId: rec.typeId,
        zoneId: rec.zoneId,
        health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
      });
    }
  }
  loop.foundNames.push("Aaahh!! (1 Lerdo surgiu!)");
}

function drawIntoFreeSlot(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "search" }>,
  actorZone: string,
  drawIndex: number,
  random: () => number,
  loop: SearchLoopState,
): SearchStepOutcome {
  const searchRes = searchItem(loop.currentDeck, loop.currentInv, {
    random,
    preferSlot: command.preferSlot ?? "backpack",
    reshuffleDiscardWhenEmpty: true,
  });
  if (!searchRes.ok || searchRes.item === undefined) {
    return drawIndex === 0
      ? {
          stop: true,
          error: {
            code: searchRes.errorCode ?? "DECK_EXHAUSTED",
            message: searchRes.errorMessage ?? "Não foi possível buscar equipamentos nesta zona.",
          },
        }
      : { stop: true };
  }
  loop.currentDeck = searchRes.deck;
  loop.currentInv = searchRes.inventory;
  if (searchRes.ambush === true) {
    spawnAmbushWalker(state, loop, actorZone);
  } else {
    const def = resolveItemDef(state, searchRes.item.definitionId);
    loop.foundNames.push(def?.name ?? searchRes.item.definitionId);
  }
  return { stop: false };
}

function applyFullInventoryDiscard(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "search" }>,
  activeCharId: string,
  drawnCard: ItemInstance,
  loop: SearchLoopState,
): SearchStepOutcome {
  const lootRes = resolveSearchLoot(loop.currentInv, drawnCard, command.discardCardId, {
    ...getBodyContextForCharacter(state, activeCharId),
    preferSlot: command.preferSlot ?? "backpack",
  });
  if (!lootRes.ok) {
    return {
      stop: true,
      error: {
        code: lootRes.errorCode ?? "INVENTORY_FULL",
        message: lootRes.errorMessage ?? "Não foi possível resolver o loot da busca.",
      },
    };
  }
  loop.currentInv = lootRes.inventory;
  if (lootRes.discardedCard !== undefined && lootRes.discardedCard !== null) {
    loop.currentDeck = discardEquipmentCard(loop.currentDeck, lootRes.discardedCard);
  }
  const def = resolveItemDef(state, drawnCard.definitionId);
  loop.foundNames.push(def?.name ?? drawnCard.definitionId);
  return { stop: false };
}

function drawIntoFullInventory(params: {
  readonly state: SoloMatchState;
  readonly command: Extract<SoloCommand, { type: "search" }>;
  readonly activeCharId: string;
  readonly actorZone: string;
  readonly drawIndex: number;
  readonly drawsTarget: number;
  readonly random: () => number;
  readonly loop: SearchLoopState;
}): SearchStepOutcome {
  const { state, command, activeCharId, actorZone, drawIndex, drawsTarget, random, loop } = params;
  const drawRes = drawEquipmentCard(loop.currentDeck, { random, reshuffleDiscardWhenEmpty: true });
  if (!drawRes.ok) {
    return drawIndex === 0
      ? {
          stop: true,
          error: {
            code: "DECK_EXHAUSTED",
            message: drawRes.errorMessage ?? "Baralho de equipamentos esgotado.",
          },
        }
      : { stop: true };
  }
  loop.currentDeck = drawRes.deck;
  if (drawRes.ambush) {
    spawnAmbushWalker(state, loop, actorZone);
    return { stop: false };
  }
  if (command.discardCardId !== undefined) {
    return applyFullInventoryDiscard(state, command, activeCharId, drawRes.card, loop);
  }
  loop.pendingLoot = {
    survivorId: activeCharId,
    drawnCard: drawRes.card,
    remainingDraws: drawsTarget - drawIndex - 1,
  };
  const def = resolveItemDef(state, drawRes.card.definitionId);
  loop.foundNames.push(`${def?.name ?? drawRes.card.definitionId} (escolha descarte)`);
  return { stop: true };
}

export function runSearchDraws(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "search" }>,
  activeCharId: string,
  activeChar: CharacterState,
) {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const inv = state.match.inventories[activeCharId];
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const hasTorch = inv.hands.some((item) => {
    const meta: Readonly<Record<string, unknown>> =
      resolveItemDef(state, item.definitionId)?.metadata ?? {};
    return Boolean(meta.searchBonusCards);
  });
  const drawsTarget = 1 + (hasTorch ? 1 : 0) + getSurvivorSearchModifiers(activeChar).extraCards;
  const loop: SearchLoopState = {
    currentDeck: state.match.equipmentDeck,
    currentInv: inv,
    nextSpawning: state.match.spawning,
    nextEnemies: [...state.match.enemies],
    pendingLoot: null,
    foundNames: [],
    ambushCount: 0,
  };
  for (let i = 0; i < drawsTarget; i++) {
    const step =
      getFreeCapacity(loop.currentInv) > 0
        ? drawIntoFreeSlot(state, command, actorZone, i, rng.next, loop)
        : drawIntoFullInventory({
            state,
            command,
            activeCharId,
            actorZone,
            drawIndex: i,
            drawsTarget,
            random: rng.next,
            loop,
          });
    if (step.error !== undefined) return { error: step.error };
    if (step.stop) break;
  }
  return { loop, rngCallsConsumed: rng.checkpoint().callsConsumed };
}
