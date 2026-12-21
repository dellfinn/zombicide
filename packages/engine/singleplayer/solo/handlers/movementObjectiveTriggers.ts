import type { CharacterState } from "../../../characters/index.ts";
import type { EnemyState } from "../../../enemies/index.ts";
import {
  getFreeCapacity,
  resolveSearchLoot,
  type InventoryState,
} from "../../../inventory/index.ts";
import type { MissionEvent } from "../../../missions/index.ts";
import type { NavigationGraph, ZoneId } from "../../../navigation/index.ts";
import {
  resolveBuildingSpawn,
  resolveSpawn,
  type BoardSpawnToken,
} from "../../../spawning/index.ts";
import type { SoloMatchState } from "../../types.ts";
import { highestDangerLevel } from "../stateSync.ts";
import { getBodyContextForCharacter } from "../weapons.ts";

export interface ObjectiveTriggerState {
  spawning: SoloMatchState["match"]["spawning"];
  zombieDeck: SoloMatchState["zombieDeck"];
  readonly enemies: EnemyState[];
  inventories: Readonly<Record<string, InventoryState>>;
  equipmentDeck: SoloMatchState["match"]["equipmentDeck"];
  readonly triggerNotes: string[];
}

function grantFreeDragonBile(
  state: SoloMatchState,
  activeCharId: string,
  trig: ObjectiveTriggerState,
): void {
  const inv = trig.inventories[activeCharId];
  if (inv === undefined || getFreeCapacity(inv) <= 0) return;
  const inDrawIdx = trig.equipmentDeck.drawPile.findIndex((c) => c.definitionId === "dragon-bile");
  const inDiscardIdx =
    inDrawIdx === -1
      ? trig.equipmentDeck.discardPile.findIndex((c) => c.definitionId === "dragon-bile")
      : -1;
  if (inDrawIdx === -1 && inDiscardIdx === -1) return;
  const card =
    inDrawIdx !== -1
      ? trig.equipmentDeck.drawPile[inDrawIdx]
      : trig.equipmentDeck.discardPile[inDiscardIdx];
  const lootRes = resolveSearchLoot(inv, card, undefined, {
    ...getBodyContextForCharacter(state, activeCharId),
    preferSlot: "backpack",
  });
  if (!lootRes.ok) return;
  trig.equipmentDeck = {
    ...trig.equipmentDeck,
    drawPile:
      inDrawIdx !== -1
        ? trig.equipmentDeck.drawPile.filter((_, i) => i !== inDrawIdx)
        : trig.equipmentDeck.drawPile,
    discardPile:
      inDiscardIdx !== -1
        ? trig.equipmentDeck.discardPile.filter((_, i) => i !== inDiscardIdx)
        : trig.equipmentDeck.discardPile,
  };
  trig.inventories = { ...trig.inventories, [activeCharId]: lootRes.inventory };
  trig.triggerNotes.push("Bile de Dragão obtida!");
}

function spawnQuestNecromancerOrAbomination(
  state: SoloMatchState,
  targetZone: ZoneId,
  trig: ObjectiveTriggerState,
): void {
  let spawned = resolveSpawn(trig.spawning, {
    typeId: "necromancer",
    zoneId: targetZone,
    count: 1,
    exhaustionPolicy: "cap_to_available",
  });
  if (!spawned.ok || spawned.spawnedEnemies.length === 0) {
    spawned = resolveSpawn(trig.spawning, {
      typeId: "abomination",
      zoneId: targetZone,
      count: 1,
      exhaustionPolicy: "cap_to_available",
    });
  }
  if (!spawned.ok || spawned.spawnedEnemies.length === 0) return;
  trig.spawning = spawned.state;
  for (const rec of spawned.spawnedEnemies) {
    const def = state.match.enemyDefinitions[rec.typeId];
    trig.enemies.push({
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === "necromancer" ? { entrySpawnZoneId: rec.zoneId } : {}),
    });
    trig.triggerNotes.push(`${def?.name ?? rec.typeId} surgiu em ${rec.zoneId}!`);
  }
}

function spawnQuestImmediateZombies(params: {
  readonly state: SoloMatchState;
  readonly targetZone: ZoneId;
  readonly trig: ObjectiveTriggerState;
  readonly topDanger: ReturnType<typeof highestDangerLevel>;
  readonly nextDoors: NavigationGraph["doors"];
  readonly nextSpawnTokens: readonly BoardSpawnToken[];
  readonly rngNext: () => number;
}): void {
  const { state, targetZone, trig, topDanger, nextDoors, nextSpawnTokens, rngNext } = params;
  const bRes = resolveBuildingSpawn(
    { spawnState: trig.spawning, deck: trig.zombieDeck, spawnTokens: nextSpawnTokens },
    [targetZone],
    {
      dangerLevel: topDanger,
      random: rngNext,
      graph: { ...state.match.navigation.graph, doors: nextDoors },
    },
  );
  trig.spawning = bRes.spawnState;
  trig.zombieDeck = bRes.deck;
  for (const rec of bRes.spawnedEnemies) {
    const def = state.match.enemyDefinitions[rec.typeId];
    trig.enemies.push({
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === "necromancer" ? { entrySpawnZoneId: rec.zoneId } : {}),
    });
  }
  if (bRes.spawnedEnemies.length > 0) {
    trig.triggerNotes.push(`${bRes.spawnedEnemies.length} zumbi(s) surgiram em ${targetZone}!`);
  }
}

export function applyObjectiveQuestTriggers(params: {
  readonly state: SoloMatchState;
  readonly activeCharId: string;
  readonly actorZone: ZoneId;
  readonly events: readonly MissionEvent[];
  readonly nextDoors: NavigationGraph["doors"];
  readonly nextSpawnTokens: readonly BoardSpawnToken[];
  readonly nextCharacters: Readonly<Record<string, CharacterState>>;
  readonly rngNext: () => number;
}): ObjectiveTriggerState {
  const { state, activeCharId, actorZone, events, nextDoors, nextSpawnTokens, rngNext } = params;
  const trig: ObjectiveTriggerState = {
    spawning: state.match.spawning,
    zombieDeck: state.zombieDeck,
    enemies: [...state.match.enemies],
    inventories: state.match.inventories,
    equipmentDeck: state.match.equipmentDeck,
    triggerNotes: [],
  };
  const topDanger = highestDangerLevel(Object.values(params.nextCharacters));
  for (const ev of events) {
    if (ev.type !== "QUEST_RULE_TRIGGERED") continue;
    const targetZone = ev.zoneId ?? actorZone;
    if (ev.triggerKind === "spawn_necromancer_or_abomination") {
      spawnQuestNecromancerOrAbomination(state, targetZone, trig);
    } else if (ev.triggerKind === "immediate_zombie_spawn") {
      spawnQuestImmediateZombies({
        state,
        targetZone,
        trig,
        topDanger,
        nextDoors,
        nextSpawnTokens,
        rngNext,
      });
    } else if (ev.triggerKind === "grant_free_dragon_bile") {
      grantFreeDragonBile(state, activeCharId, trig);
    }
  }
  return trig;
}
