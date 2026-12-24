import type { EnemyState } from "../enemies/types.ts";
import { findShortestPath, isBuildingZone } from "../navigation/index.ts";
import type { DoorId, ZoneId } from "../navigation/types.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../scenarios/defaults.ts";
import type { ScenarioNumber } from "../scenarios/types.ts";
import {
  canSurvivorSearch,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  getMovementCostForZone,
  getValidAttackTargetIds,
  type SoloCommand,
  type SoloMatchState,
} from "../singleplayer/index.ts";

export const ALL_MISSION_NUMBERS: readonly ScenarioNumber[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export const DEFAULT_MISSION_SEEDS: Readonly<Record<ScenarioNumber, number>> = {
  0: 20260,
  1: 20391,
  2: 20522,
  3: 20653,
  4: 20784,
  5: 20915,
  6: 21046,
  7: 21177,
  8: 21308,
  9: 21439,
  10: 21570,
};

export const DEFAULT_MISSION_HEROES: readonly string[] = [
  "clovis",
  "nelly",
  "baldric",
  "samson",
  "silas",
  "ann",
];

function getActiveCharacterId(state: SoloMatchState): string | null {
  const participant = state.match.participants.find(
    (p) => p.playerId === state.match.activePlayerId,
  );
  return participant?.characterId ?? null;
}

function resolvePendingDecision(state: SoloMatchState): SoloCommand | null {
  if (state.pendingSearchLoot !== null && state.pendingSearchLoot !== undefined) {
    return {
      type: "resolve_search_loot",
      discardCardId: state.pendingSearchLoot.drawnCard.instanceId,
    };
  }

  if (state.pendingNecromancerKillRewards.length > 0) {
    const removable =
      state.spawnTokens.find((t) => t.kind === "necromancer") ?? state.spawnTokens[0];
    if (removable !== undefined) {
      return {
        type: "choose_necromancer_spawn_removal",
        tokenId: removable.id,
        necromancerId: state.pendingNecromancerKillRewards[0],
      };
    }
  }

  for (const participant of state.match.participants) {
    const char = state.match.characters[participant.characterId];
    const pending = char?.pendingSkillChoices?.[0];
    if (pending !== undefined && pending.options.length > 0) {
      return {
        type: "choose_skill",
        characterId: participant.characterId,
        tier: pending.tier,
        skillId: pending.options[0],
      };
    }
  }

  return null;
}

function enemyPriorityScore(enemy: EnemyState, maxWeaponDamage: number): number {
  if (enemy.typeId === "necromancer") return 100;
  if (enemy.typeId === "abomination") return maxWeaponDamage >= 3 ? 95 : 10;
  if (enemy.typeId === "runner") return 80;
  if (enemy.typeId === "fatty") return maxWeaponDamage >= 2 ? 70 : 15;
  return 60;
}

function pickBestAttackTarget(
  state: SoloMatchState,
  characterId: string,
  activeZoneId: ZoneId,
): string | null {
  const validIds = getValidAttackTargetIds(state, characterId);
  if (validIds.length === 0) return null;

  const inv = state.match.inventories[characterId];
  const profiles =
    inv !== undefined ? getEquippedWeaponProfiles(inv, state.match.equipmentDeck.definitions) : [];
  const maxDamage = profiles.reduce((best, p) => Math.max(best, p.damage), 1);

  const validSet = new Set(validIds);
  const candidates = state.match.enemies.filter((e) => e.health > 0 && validSet.has(e.id));
  if (candidates.length === 0) return validIds[0] ?? null;

  let bestEnemy: EnemyState = candidates[0];
  let bestScore = -1;
  for (const enemy of candidates) {
    const sameZoneBonus = enemy.zoneId === activeZoneId ? 50 : 0;
    const score = enemyPriorityScore(enemy, maxDamage) + sameZoneBonus;
    if (score > bestScore || (score === bestScore && enemy.id < bestEnemy.id)) {
      bestEnemy = enemy;
      bestScore = score;
    }
  }
  return bestEnemy.id;
}

function findBackpackItemToEquip(state: SoloMatchState, characterId: string): SoloCommand | null {
  const inv = state.match.inventories[characterId];
  if (inv === undefined || inv.backpack.length === 0) return null;

  const defs = state.match.equipmentDeck.definitions;
  for (const item of inv.backpack) {
    const def = defs[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    if (def === undefined) continue;
    const isBodyArmor =
      (def.equippableInArmorSlot === true || def.slotRestriction === "body") &&
      def.slotRestriction !== "hand" &&
      def.metadata?.shieldReroll !== true;
    if (isBodyArmor && inv.armor === null) {
      return { type: "equip", instanceId: item.instanceId, targetSlot: "armor" };
    }
    if (def.category === "weapon" && inv.hands.length < 2) {
      return { type: "equip", instanceId: item.instanceId, targetSlot: "hands" };
    }
  }
  return null;
}

function collectMissionTargetZones(state: SoloMatchState): readonly ZoneId[] {
  const targets: ZoneId[] = [];
  const { mission, beaconZones, exitZoneId } = state.match;

  if (mission.objectiveTokens !== undefined) {
    for (const token of Object.values(mission.objectiveTokens)) {
      if (!token.taken) {
        targets.push(token.zoneId);
      }
    }
  }

  if (mission.vaults !== undefined) {
    for (const vault of Object.values(mission.vaults)) {
      if (vault.remainingArtifacts.length > 0) {
        targets.push(vault.zoneId);
      }
    }
  }

  for (const beaconZone of beaconZones) {
    if (!mission.activeBeaconZones.includes(beaconZone)) {
      targets.push(beaconZone);
    }
  }

  if (targets.length === 0 && exitZoneId !== null) {
    targets.push(exitZoneId);
  }

  return targets;
}

function pickImmediateZoneAction(
  state: SoloMatchState,
  characterId: string,
  activeZoneId: ZoneId,
): SoloCommand | null {
  const { mission, beaconZones, exitZoneId, enemies } = state.match;

  if (mission.objectiveTokens !== undefined) {
    for (const token of Object.values(mission.objectiveTokens)) {
      if (!token.taken && token.zoneId === activeZoneId) {
        return { type: "pickup_objective", objectiveId: token.id };
      }
    }
  }

  if (mission.vaults !== undefined) {
    for (const vault of Object.values(mission.vaults)) {
      if (vault.remainingArtifacts.length > 0 && vault.zoneId === activeZoneId) {
        return {
          type: "pickup_vault_artifact",
          vaultId: vault.id,
          artifactId: vault.remainingArtifacts[0],
        };
      }
    }
  }

  if (beaconZones.includes(activeZoneId) && !mission.activeBeaconZones.includes(activeZoneId)) {
    return { type: "interact" };
  }

  const remainingTokens = Object.values(mission.objectiveTokens ?? {}).filter((t) => !t.taken);
  const remainingVaults = Object.values(mission.vaults ?? {}).filter(
    (v) => v.remainingArtifacts.length > 0,
  );
  const remainingBeacons = beaconZones.filter((z) => !mission.activeBeaconZones.includes(z));
  const zombiesInZone = enemies.filter((e) => e.health > 0 && e.zoneId === activeZoneId).length;

  if (
    exitZoneId !== null &&
    activeZoneId === exitZoneId &&
    zombiesInZone === 0 &&
    remainingTokens.length === 0 &&
    remainingVaults.length === 0 &&
    remainingBeacons.length === 0
  ) {
    return { type: "escape_exit" };
  }

  const char = state.match.characters[characterId];
  if (char !== undefined && char.health <= 1) {
    const inv = state.match.inventories[characterId];
    const food = inv?.backpack.find((item) => {
      const def =
        state.match.equipmentDeck.definitions[item.definitionId] ??
        DEFAULT_ITEM_DEFINITIONS[item.definitionId];
      return def?.category === "consumable" && def.metadata?.food === true;
    });
    if (food !== undefined) {
      return { type: "consume_food", instanceId: food.instanceId };
    }
  }

  return null;
}

function isDoorUnlocked(state: SoloMatchState, doorId: DoorId): boolean {
  const coloredDef = state.match.missionDefinition.coloredDoors?.find((d) => d.doorId === doorId);
  if (coloredDef === undefined) return true;
  if (coloredDef.unlockCondition.kind === "always_openable") return true;
  return state.match.mission.unlockedDoorIds?.includes(doorId) ?? false;
}

function findNextStepTowardTargets(
  state: SoloMatchState,
  characterId: string,
  activeZoneId: ZoneId,
  targets: readonly ZoneId[],
  allowClosedDoors: boolean,
): ZoneId | null {
  const graph = state.match.navigation.graph;
  let bestPath: readonly ZoneId[] | null = null;

  for (const target of targets) {
    if (target === activeZoneId) continue;
    const res = findShortestPath(graph, activeZoneId, target, {
      allowClosedDoors,
    });
    if (!res.reachable || res.path.length < 2) continue;
    if (
      bestPath === null ||
      res.path.length < bestPath.length ||
      (res.path.length === bestPath.length && res.path[1] < bestPath[1])
    ) {
      bestPath = res.path;
    }
  }

  if (bestPath === null) return null;
  const nextZone = bestPath[1];
  const conn = Object.values(graph.connections).find(
    (c) =>
      (c.from === activeZoneId && c.to === nextZone) ||
      (c.to === activeZoneId && c.from === nextZone),
  );
  if (conn === undefined) return null;
  if (conn.doorId !== undefined) {
    const door = graph.doors[conn.doorId];
    if (door !== undefined && door.state === "closed") {
      return null;
    }
  }

  const char = state.match.characters[characterId];
  const cost = getMovementCostForZone(state, characterId, nextZone);
  if (char === undefined || char.actionsRemaining < cost.apCost) return null;
  return nextZone;
}

function pickDoorToOpen(
  state: SoloMatchState,
  characterId: string,
  activeZoneId: ZoneId,
  targets: readonly ZoneId[],
): DoorId | null {
  const inv = state.match.inventories[characterId];
  if (inv === undefined || getBestDoorOpener(inv, state.match.equipmentDeck.definitions) === null) {
    return null;
  }
  const adjacent = getAdjacentClosedDoors(state, characterId).filter((id) =>
    isDoorUnlocked(state, id),
  );
  if (adjacent.length === 0) return null;

  const graph = state.match.navigation.graph;
  for (const target of targets) {
    if (target === activeZoneId) continue;
    const res = findShortestPath(graph, activeZoneId, target, { allowClosedDoors: true });
    if (!res.reachable || res.path.length < 2) continue;
    const nextZone = res.path[1];
    const conn = Object.values(graph.connections).find(
      (c) =>
        c.doorId !== undefined &&
        adjacent.includes(c.doorId) &&
        ((c.from === activeZoneId && c.to === nextZone) ||
          (c.to === activeZoneId && c.from === nextZone)),
    );
    if (conn?.doorId !== undefined) {
      return conn.doorId;
    }
  }

  return adjacent[0] ?? null;
}

/**
 * Escolhe determinísticamente a próxima ação tática válida para o sobrevivente ativo,
 * cobrindo todas as missões oficiais (0 a 10): objetivos, criptas, portas, busca,
 * equipamento, combate, movimentação guiada por BFS e encerramento de turno.
 */
export function chooseNextDeterministicCommand(state: SoloMatchState): SoloCommand {
  if (state.match.mission.status !== "in_progress") {
    return { type: "end_turn" };
  }

  const pendingDecision = resolvePendingDecision(state);
  if (pendingDecision !== null) {
    return pendingDecision;
  }

  const activeCharId = getActiveCharacterId(state);
  if (activeCharId === null) {
    return { type: "end_turn" };
  }

  const char = state.match.characters[activeCharId];
  if (char === undefined || char.health <= 0 || char.actionsRemaining <= 0) {
    return { type: "end_turn" };
  }

  const activeZoneId = state.match.navigation.entities[activeCharId]?.zoneId ?? char.zoneId;

  // 1. Ações imediatas de missão na zona atual (objetivo, artefato de cripta, farol, saída)
  const immediate = pickImmediateZoneAction(state, activeCharId, activeZoneId);
  if (immediate !== null) {
    return immediate;
  }

  // 2. Combate prioritário se houver zumbis na mesma zona ou alvos válidos no alcance
  const zombiesInSameZone = state.match.enemies.some(
    (e) => e.health > 0 && e.zoneId === activeZoneId,
  );
  const attackTargetId = pickBestAttackTarget(state, activeCharId, activeZoneId);
  if (attackTargetId !== null && zombiesInSameZone) {
    return { type: "attack", targetEnemyId: attackTargetId };
  }

  // 3. Recarregar arma descarregada quando seguro
  const inv = state.match.inventories[activeCharId];
  const unloadedHandWeapon = inv?.hands.find((item) =>
    state.unloadedWeaponIds.includes(item.instanceId),
  );
  if (unloadedHandWeapon !== undefined) {
    return { type: "reload_weapon", weaponInstanceId: unloadedHandWeapon.instanceId };
  }

  // 4. Equipar arma/armadura útil da mochila
  const equipCmd = findBackpackItemToEquip(state, activeCharId);
  if (equipCmd !== null) {
    return equipCmd;
  }

  // 5. Ataque à distância/corpo a corpo em alvo no alcance
  if (attackTargetId !== null) {
    return { type: "attack", targetEnemyId: attackTargetId };
  }

  // 6. Buscar em prédio seguro se ainda não buscou neste turno e precisa de recursos/comida
  const searchCheck = canSurvivorSearch(state, activeCharId);
  const needsFood = state.match.missionDefinition.officialQuest?.requirements.some(
    (r) => r.kind === "gather_food_cards",
  );
  const hasLowGear = (inv?.hands.length ?? 0) < 2 || (inv?.backpack.length ?? 0) < 2;
  if (searchCheck.allowed && (needsFood === true || hasLowGear)) {
    return { type: "search", preferSlot: "backpack" };
  }

  // 7. Abrir porta fechada adjacente (priorizando direção dos objetivos)
  const missionTargets = collectMissionTargetZones(state);
  const doorToOpen = pickDoorToOpen(state, activeCharId, activeZoneId, missionTargets);
  if (doorToOpen !== null) {
    return { type: "open_door", doorId: doorToOpen };
  }

  // 8. Mover em direção aos objetivos da missão (atravessando rotas abertas ou aproximando-se de portas)
  const stepToMission =
    findNextStepTowardTargets(state, activeCharId, activeZoneId, missionTargets, false) ??
    findNextStepTowardTargets(state, activeCharId, activeZoneId, missionTargets, true);
  if (stepToMission !== null) {
    return { type: "move", targetZoneId: stepToMission };
  }

  // 9. Se precisa de comida (ex.: Missão 4 · Fome), buscar salas de prédio ainda não visitadas
  if (needsFood === true) {
    const buildingZones = Object.values(state.match.navigation.graph.zones)
      .filter((z) => isBuildingZone(z) && z.id !== activeZoneId)
      .map((z) => z.id);
    const stepToBuilding =
      findNextStepTowardTargets(state, activeCharId, activeZoneId, buildingZones, false) ??
      findNextStepTowardTargets(state, activeCharId, activeZoneId, buildingZones, true);
    if (stepToBuilding !== null) {
      return { type: "move", targetZoneId: stepToBuilding };
    }
  }

  // 10. Aproximar-se do inimigo vivo mais próximo para limpar ameaças
  const enemyZones = Array.from(
    new Set(state.match.enemies.filter((e) => e.health > 0).map((e) => e.zoneId)),
  );
  const stepToEnemy =
    findNextStepTowardTargets(state, activeCharId, activeZoneId, enemyZones, false) ??
    findNextStepTowardTargets(state, activeCharId, activeZoneId, enemyZones, true);
  if (stepToEnemy !== null) {
    return { type: "move", targetZoneId: stepToEnemy };
  }

  return { type: "end_turn" };
}
