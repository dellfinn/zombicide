import {
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  getSurvivorFreeActions,
  type CharacterState,
  type ConcreteActionType,
  type DangerLevel,
} from "../../characters/index.ts";
import type { EnemyState, PhaseSpawnToken } from "../../enemies/index.ts";
import {
  discardEquipmentCard,
  type EquipmentDeck,
  type ItemDefinition,
} from "../../equipment/index.ts";
import { clearInventoryToDiscard, type InventoryState } from "../../inventory/index.ts";
import type { MissionState } from "../../missions/index.ts";
import type { NavigationState, ZoneId } from "../../navigation/index.ts";
import type { BoardSpawnToken, SpawnState } from "../../spawning/index.ts";
import type { SoloMatchState } from "../types.ts";

export const DANGER_ORDER: readonly DangerLevel[] = ["blue", "yellow", "orange", "red"];
export const FOOD_IDS = new Set(["apples", "salted-meat", "water"]);

function isSpawnTokenColor(value: string | undefined): value is BoardSpawnToken["color"] {
  return value === "red" || value === "blue" || value === "green" || value === "necromancer";
}

export function highestDangerLevel(characters: readonly CharacterState[]): DangerLevel {
  let maxRank = 0;
  for (const ch of characters) {
    if (ch.health <= 0) continue;
    const rank = DANGER_ORDER.indexOf(ch.dangerLevel);
    if (rank > maxRank) {
      maxRank = rank;
    }
  }
  return DANGER_ORDER[maxRank] ?? "blue";
}

export function getActiveParticipant(state: SoloMatchState) {
  const found = state.match.participants.find((p) => p.playerId === state.match.activePlayerId);
  return found ?? state.match.participants[0];
}

export function isSurvivorEscaped(mission: MissionState, characterId: string): boolean {
  return mission.survivors[characterId]?.escaped === true;
}

export function resolveDiscardXpBonus(
  card: { readonly definitionId: string },
  definitions: Readonly<Record<string, ItemDefinition>>,
): number {
  const def = definitions[card.definitionId];
  if (typeof def?.xpBonus === "number" && def.xpBonus > 0) return def.xpBonus;
  if (typeof def?.metadata?.xpBonus === "number" && def.metadata.xpBonus > 0) {
    return def.metadata.xpBonus;
  }
  return 0;
}

export function syncNavigationEntities(
  navigation: NavigationState,
  characters: Readonly<Record<string, CharacterState>>,
  activePlayerId?: string,
): NavigationState {
  const nextEntities = { ...navigation.entities };
  for (const [charId, charState] of Object.entries(characters)) {
    const existing = nextEntities[charId];
    if (existing !== undefined) {
      nextEntities[charId] = {
        ...existing,
        zoneId: charState.zoneId,
        actionsRemaining: charState.actionsRemaining,
      };
    }
  }
  return {
    ...navigation,
    ...(activePlayerId !== undefined ? { activePlayerId } : {}),
    entities: nextEntities,
  };
}

export function addNoise(
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  zoneId: ZoneId,
  amount = 1,
): Readonly<Record<ZoneId, number>> {
  const next = { ...noiseByZone };
  next[zoneId] = (next[zoneId] ?? 0) + amount;
  return next;
}

export function computeTeamFoodCounts(
  inventories: Readonly<Record<string, InventoryState>>,
  characters: Readonly<Record<string, CharacterState>>,
): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const [charId, inv] of Object.entries(inventories)) {
    if ((characters[charId]?.health ?? 0) <= 0) continue;
    const allItems = [...inv.hands, ...inv.backpack, ...(inv.armor !== null ? [inv.armor] : [])];
    for (const item of allItems) {
      if (FOOD_IDS.has(item.definitionId)) {
        counts[item.definitionId] = (counts[item.definitionId] ?? 0) + 1;
      }
    }
  }
  return counts;
}

export function computeZombieCountByZone(
  enemies: readonly EnemyState[],
): Readonly<Record<ZoneId, number>> {
  const counts: Record<ZoneId, number> = {};
  for (const e of enemies) {
    if (e.health > 0) {
      counts[e.zoneId] = (counts[e.zoneId] ?? 0) + 1;
    }
  }
  return counts;
}

export function syncMissionSurvivors(
  mission: MissionState,
  state: SoloMatchState["match"],
  spawnTokens?: readonly BoardSpawnToken[],
): MissionState {
  const nextSurvivors: Record<string, MissionState["survivors"][string]> = {};
  for (const p of state.participants) {
    const ch = state.characters[p.characterId];
    const entity = state.navigation.entities[p.characterId];
    const prev = mission.survivors[p.characterId];
    nextSurvivors[p.characterId] = {
      ...prev,
      id: p.characterId,
      zoneId: entity?.zoneId ?? ch.zoneId ?? state.missionDefinition.startZoneId,
      alive: ch.health > 0,
      xp: ch.xp,
    };
  }
  const activeSpawnZones =
    spawnTokens !== undefined
      ? spawnTokens.filter((t) => t.active).map((t) => t.zoneId)
      : mission.activeSpawnZones;
  const activeSpawnTokenCount =
    spawnTokens !== undefined
      ? spawnTokens.filter((t) => t.active).length
      : mission.activeSpawnTokenCount;

  return {
    ...mission,
    survivors: nextSurvivors,
    teamFoodCards: computeTeamFoodCounts(state.inventories, state.characters),
    zombieCountByZone: computeZombieCountByZone(state.enemies),
    ...(activeSpawnZones !== undefined ? { activeSpawnZones } : {}),
    ...(activeSpawnTokenCount !== undefined ? { activeSpawnTokenCount } : {}),
  };
}

export function handleSurvivorDeaths(params: {
  readonly prevCharacters: Readonly<Record<string, CharacterState>>;
  readonly nextCharacters: Readonly<Record<string, CharacterState>>;
  readonly inventories: Readonly<Record<string, InventoryState>>;
  readonly equipmentDeck: EquipmentDeck;
}): {
  readonly inventories: Readonly<Record<string, InventoryState>>;
  readonly equipmentDeck: EquipmentDeck;
  readonly newlyDeadIds: readonly string[];
} {
  let nextDeck = params.equipmentDeck;
  const nextInventories: Record<string, InventoryState> = { ...params.inventories };
  const newlyDeadIds: string[] = [];

  for (const [charId, nextChar] of Object.entries(params.nextCharacters)) {
    const prevHealth = params.prevCharacters[charId]?.health ?? 0;
    if (prevHealth > 0 && nextChar.health <= 0) {
      newlyDeadIds.push(charId);
      const inv = nextInventories[charId];
      if (inv !== undefined) {
        const cleared = clearInventoryToDiscard(inv);
        nextInventories[charId] = cleared.inventory;
        for (const card of cleared.discardedCards) {
          nextDeck = discardEquipmentCard(nextDeck, card);
        }
      }
    }
  }

  return {
    inventories: nextInventories,
    equipmentDeck: nextDeck,
    newlyDeadIds,
  };
}

export function consumeActionOrTypedFree(
  survivor: CharacterState,
  actionType: ConcreteActionType,
  apCost = 1,
): { readonly ok: boolean; readonly survivor: CharacterState; readonly usedFreeAction: boolean } {
  if (apCost === 0) {
    return { ok: true, survivor, usedFreeAction: true };
  }
  if (canUseTypedFreeAction(getSurvivorFreeActions(survivor), actionType)) {
    const freeRes = consumeTypedFreeAction(survivor, actionType);
    if (freeRes.ok) {
      return { ok: true, survivor: freeRes.survivor, usedFreeAction: true };
    }
  }
  if (survivor.actionsRemaining < apCost) {
    return { ok: false, survivor, usedFreeAction: false };
  }
  return {
    ok: true,
    survivor: {
      ...survivor,
      actionsRemaining: Math.max(0, survivor.actionsRemaining - apCost),
    },
    usedFreeAction: false,
  };
}

export function toPhaseSpawnTokens(tokens: readonly BoardSpawnToken[]): readonly PhaseSpawnToken[] {
  return tokens.map((t) => ({
    id: t.id,
    zoneId: t.zoneId,
    kind: t.kind,
    color: t.color,
    active: t.active,
    ...(t.ownerNecromancerId !== undefined && t.ownerNecromancerId.length > 0
      ? { ownerNecromancerId: t.ownerNecromancerId }
      : {}),
  }));
}

export function mergePhaseSpawnTokensBack(
  existing: readonly BoardSpawnToken[],
  updated: readonly PhaseSpawnToken[],
): readonly BoardSpawnToken[] {
  const byId = new Map(updated.map((t) => [t.id, t]));
  return existing.map((token) => {
    const next = byId.get(token.id);
    if (next === undefined) return token;
    return {
      ...token,
      zoneId: next.zoneId,
      kind: next.kind,
      color: isSpawnTokenColor(next.color) ? next.color : token.color,
      active: next.active ?? token.active,
      ownerNecromancerId: next.ownerNecromancerId,
    };
  });
}

export function syncSpawnStateFromPhase(
  prevSpawning: SpawnState,
  phaseReserve: Readonly<Record<string, number>>,
  phaseNextSeq: Readonly<Record<string, number>>,
  phaseEnemies: Readonly<Record<string, EnemyState>>,
): SpawnState {
  const spawnedList = Object.values(phaseEnemies).map((e) => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }));
  const onBoardCountByType: Record<string, number> = {};
  for (const e of spawnedList) {
    onBoardCountByType[e.typeId] = (onBoardCountByType[e.typeId] ?? 0) + 1;
  }
  const nextPools: Record<string, SpawnState["pools"][string]> = {};
  for (const [typeId, pool] of Object.entries(prevSpawning.pools)) {
    const onBoard = onBoardCountByType[typeId] ?? 0;
    const expectedAvail = Math.max(
      0,
      pool.initialTotal - onBoard - pool.specialReserve - pool.permanentlyRemoved,
    );
    const availFromPhase = phaseReserve[typeId];
    const available =
      availFromPhase !== undefined &&
      availFromPhase + onBoard + pool.specialReserve + pool.permanentlyRemoved === pool.initialTotal
        ? availFromPhase
        : expectedAvail;
    nextPools[typeId] = {
      ...pool,
      onBoard,
      available,
    };
  }
  return {
    ...prevSpawning,
    pools: nextPools,
    enemies: spawnedList,
    nextSequenceByType: { ...prevSpawning.nextSequenceByType, ...phaseNextSeq },
  };
}
