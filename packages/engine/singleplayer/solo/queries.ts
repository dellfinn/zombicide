import {
  canUseTypedFreeAction,
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  getSurvivorSearchModifiers,
} from "../../characters/index.ts";
import type { AttackKind } from "../../combat/index.ts";
import {
  compareIds,
  getDistance,
  type DoorId,
  type NavigationGraph,
  type ZoneId,
} from "../../navigation/index.ts";
import { sortImmutable } from "../sortHelper.ts";
import type { SoloMatchState } from "../types.ts";
import { hasUsableTypedFreeAction, type UsableFreeActionOptions } from "./queriesFreeActions.ts";
import {
  getActivatableSkills,
  type ActivatableSkillInfo,
  type ActivatableSkillTargeting,
} from "./queriesSkills.ts";
import { getActiveParticipant, isSurvivorEscaped } from "./stateSync.ts";
import { findReachableAttackMode, getEquippedWeaponEntries } from "./weapons.ts";

export {
  getActivatableSkills,
  hasUsableTypedFreeAction,
  type ActivatableSkillInfo,
  type ActivatableSkillTargeting,
  type UsableFreeActionOptions,
};

export interface SearchEligibility {
  readonly allowed: boolean;
  readonly code?: string;
  readonly reason?: string;
}

export function hasFreeMoveAvailable(state: SoloMatchState, characterId: string): boolean {
  const ch = state.match.characters[characterId];
  if (ch === undefined) return false;
  if ((state.speedBonusMovesByChar[characterId] ?? 0) > 0) return true;
  if ((ch.pendingHitAndRunMoves ?? 0) > 0 || (ch.pendingBlitzMoves ?? 0) > 0) return true;
  if (canUseTypedFreeAction(getSurvivorFreeActions(ch), "move")) return true;
  if (state.match.freeMoveUsedByChar?.[characterId] === true) return false;
  const def = state.match.characterDefinitions[characterId];
  if (def === undefined) return false;
  return getSurvivorMovementModifiers(ch).freeMoveActions > 0;
}

export function getMovementCostForZone(
  state: SoloMatchState,
  characterId: string,
  targetZoneId: ZoneId,
): {
  readonly baseCost: number;
  readonly zombiePenalty: number;
  readonly usesFreeMove: boolean;
  readonly apCost: number;
} {
  const ch = state.match.characters[characterId];
  const originZone = state.match.navigation.entities[characterId]?.zoneId ?? ch?.zoneId ?? "";
  const zombiesInOrigin = state.match.enemies.filter(
    (e) => e.health > 0 && e.zoneId === originZone,
  ).length;
  const mods =
    ch !== undefined
      ? getSurvivorMovementModifiers(ch, { startingZoneZombieCount: zombiesInOrigin })
      : null;
  const zombiePenalty = mods?.ignoresZombiesOnExit === true ? 0 : zombiesInOrigin;
  const baseCost = 1 + zombiePenalty;
  const usesFreeMove = hasFreeMoveAvailable(state, characterId) && targetZoneId !== originZone;
  const apCost = usesFreeMove ? Math.max(0, baseCost - 1) : baseCost;
  return { baseCost, zombiePenalty, usesFreeMove, apCost };
}

export function getAdjacentClosedDoors(
  state: SoloMatchState,
  characterId?: string,
): readonly DoorId[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId;
  const zoneId =
    state.match.navigation.entities[activeId]?.zoneId ?? state.match.characters[activeId]?.zoneId;
  if (zoneId === undefined || zoneId.length === 0) return [];

  const doors = Object.values(state.match.navigation.graph.doors)
    .filter((d) => d.state === "closed" && (d.zones[0] === zoneId || d.zones[1] === zoneId))
    .map((d) => d.id);
  return sortImmutable(doors, compareIds);
}

/**
 * Retorna os `characterId`s de aliados vivos na mesma zona do sobrevivente informado.
 */
export function getTradeEligibleAllies(
  state: SoloMatchState,
  characterId?: string,
): readonly string[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId;
  const actor = state.match.characters[activeId];
  if (
    actor === undefined ||
    actor.health <= 0 ||
    isSurvivorEscaped(state.match.mission, activeId)
  ) {
    return [];
  }
  const actorZone = state.match.navigation.entities[activeId]?.zoneId ?? actor.zoneId;
  if (actorZone.length === 0) return [];

  return state.match.participants
    .filter((p) => {
      if (p.characterId === activeId) return false;
      const ally = state.match.characters[p.characterId];
      if (
        ally === undefined ||
        ally.health <= 0 ||
        isSurvivorEscaped(state.match.mission, p.characterId)
      ) {
        return false;
      }
      const allyZone = state.match.navigation.entities[p.characterId]?.zoneId ?? ally.zoneId;
      return allyZone === actorZone;
    })
    .map((p) => p.characterId);
}

function checkSearchZoneRules(
  state: SoloMatchState,
  activeId: string,
  zoneId: ZoneId,
): SearchEligibility | null {
  const ch = state.match.characters[activeId];
  const zone = state.match.navigation.graph.zones[zoneId];
  if (zone === undefined) {
    return { allowed: false, code: "INVALID_ZONE", reason: "Zona inválida." };
  }
  if (zone.category === "vault") {
    return {
      allowed: false,
      code: "SEARCH_NOT_ALLOWED_IN_VAULT",
      reason: "Não é possível buscar equipamentos em um Cofre (Vault); use Coletar Artefato.",
    };
  }
  const searchMods = getSurvivorSearchModifiers(ch);
  if (zone.category !== "building" && !searchMods.canSearchAnyZone) {
    return {
      allowed: false,
      code: "SEARCH_NOT_IN_BUILDING",
      reason: "Só é possível buscar equipamentos dentro de cômodos de edifícios (não na rua).",
    };
  }
  if (state.match.enemies.some((e) => e.health > 0 && e.zoneId === zoneId)) {
    return {
      allowed: false,
      code: "SEARCH_ZOMBIES_IN_ZONE",
      reason: "Não é possível buscar equipamentos enquanto houver zumbis na mesma zona.",
    };
  }
  return null;
}

export function canSurvivorSearch(state: SoloMatchState, characterId?: string): SearchEligibility {
  const activeId = characterId ?? getActiveParticipant(state).characterId;
  const ch = state.match.characters[activeId];
  if (ch === undefined || ch.health <= 0) {
    return { allowed: false, code: "INVALID_ACTOR", reason: "Sobrevivente derrotado." };
  }
  if (isSurvivorEscaped(state.match.mission, activeId)) {
    return {
      allowed: false,
      code: "SURVIVOR_ESCAPED",
      reason: "Sobrevivente já escapou do tabuleiro.",
    };
  }
  const zoneId = state.match.navigation.entities[activeId]?.zoneId ?? ch.zoneId;
  const zoneError = checkSearchZoneRules(state, activeId, zoneId);
  if (zoneError !== null) return zoneError;

  if (state.match.searchedThisTurnByChar?.[activeId] === true) {
    return {
      allowed: false,
      code: "SEARCH_ALREADY_USED",
      reason: "Cada sobrevivente só pode realizar 1 ação de Busca por turno.",
    };
  }
  if (
    state.match.equipmentDeck.drawPile.length === 0 &&
    state.match.equipmentDeck.discardPile.length === 0
  ) {
    return { allowed: false, code: "DECK_EXHAUSTED", reason: "Baralho de equipamentos esgotado." };
  }
  return { allowed: true };
}

export function getValidAttackTargetIds(
  state: SoloMatchState,
  characterId?: string,
  weaponId?: string,
  attackMode?: AttackKind,
): readonly string[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId;
  const survivor = state.match.characters[activeId];
  const weaponEntries = getEquippedWeaponEntries(state, activeId);
  if (weaponEntries.length === 0) return [];

  const selectedEntries =
    weaponId !== undefined && weaponId.length > 0
      ? weaponEntries.filter(
          (entry) => entry.profile.id === weaponId || entry.instance.instanceId === weaponId,
        )
      : weaponEntries;
  if (selectedEntries.length === 0) return [];

  const attackerZone = state.match.navigation.entities[activeId]?.zoneId ?? survivor?.zoneId;
  if (attackerZone === undefined || attackerZone.length === 0) return [];

  const validIds: string[] = [];
  for (const enemy of state.match.enemies) {
    if (enemy.health <= 0) continue;
    const dist = getDistance(state.match.navigation.graph, attackerZone, enemy.zoneId);
    if (dist === null || !Number.isFinite(dist)) continue;
    const reachableByAny = selectedEntries.some(
      (entry) =>
        findReachableAttackMode(
          state,
          survivor,
          entry,
          attackerZone,
          enemy.zoneId,
          dist,
          attackMode,
        ) !== null,
    );
    if (reachableByAny) validIds.push(enemy.id);
  }
  return sortImmutable(validIds, compareIds);
}

export function collectBuildingComponent(
  graph: NavigationGraph,
  seedZoneIds: readonly ZoneId[],
): readonly ZoneId[] {
  const visited = new Set<ZoneId>();
  const queue: ZoneId[] = [];

  for (const id of seedZoneIds) {
    const zone = graph.zones[id];
    if (zone !== undefined && (zone.category === "building" || zone.category === "vault")) {
      visited.add(id);
      queue.push(id);
    }
  }

  while (queue.length > 0) {
    const current = queue.pop();
    if (current === undefined) break;
    for (const conn of Object.values(graph.connections)) {
      if (conn.passage !== "open") continue;
      const next = conn.from === current ? conn.to : conn.to === current ? conn.from : null;
      if (next === null || visited.has(next)) continue;
      const nextZone = graph.zones[next];
      if (
        nextZone !== undefined &&
        (nextZone.category === "building" || nextZone.category === "vault")
      ) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return sortImmutable([...visited], compareIds);
}
