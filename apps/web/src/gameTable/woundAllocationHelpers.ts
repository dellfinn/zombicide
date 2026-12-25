import { getSurvivorDefenseModifiers } from "../../../../packages/engine/characters/index.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../packages/engine/scenarios/index.ts";
import type { ZoneId } from "../../../../packages/engine/navigation/index.ts";
import {
  getEnemyTypeLabelPt,
  previewPendingWoundAttacks,
  type SoloMatchState,
} from "../../../../packages/engine/singleplayer/index.ts";

export interface WoundAllocationSurvivorOption {
  readonly characterId: string;
  readonly name: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly bestArmorTarget: number | null;
  readonly hasShield: boolean;
  readonly armorSummary: string;
}

export interface WoundAllocationEnemyGroup {
  readonly typeId: string;
  readonly label: string;
  readonly count: number;
  readonly ignoresArmor: boolean;
}

export interface WoundAllocationZonePrompt {
  readonly zoneId: ZoneId;
  readonly totalAttacks: number;
  readonly hasAbomination: boolean;
  readonly runnerSecondActionAttacks?: number;
  readonly isExtraActivation?: boolean;
  readonly enemyGroups: readonly WoundAllocationEnemyGroup[];
  readonly survivors: readonly WoundAllocationSurvivorOption[];
}

export type WoundAllocationCountsByZone = Readonly<
  Record<ZoneId, Readonly<Record<string, number>>>
>;

function isSurvivorEscaped(state: SoloMatchState, characterId: string): boolean {
  return state.match.mission.survivors[characterId]?.escaped === true;
}

/**
 * Replica exatamente a regra de `handleEndTurn` na engine:
 * a Fase dos Zumbis só dispara quando o turno atual pertence ao último
 * sobrevivente vivo e não-evacuado que ainda não ativou na rodada.
 */
export function willEndTurnTriggerZombiesPhase(state: SoloMatchState): boolean {
  if (state.match.mission.status !== "in_progress") return false;
  const livingTurnOrder = state.match.turnOrder.filter((playerId) => {
    const participant = state.match.participants.find((item) => item.playerId === playerId);
    if (!participant) return false;
    const ch = state.match.characters[participant.characterId];
    return ch !== undefined && ch.health > 0 && !isSurvivorEscaped(state, participant.characterId);
  });
  if (livingTurnOrder.length === 0) return false;
  const nextActivated = new Set([...state.activatedPlayerIdsThisRound, state.match.activePlayerId]);
  return livingTurnOrder.every((pid) => nextActivated.has(pid));
}

function summarizeSurvivorArmor(
  state: SoloMatchState,
  characterId: string,
): {
  readonly bestArmorTarget: number | null;
  readonly hasShield: boolean;
  readonly armorSummary: string;
} {
  const inv = state.match.inventories[characterId];
  const defs = state.match.equipmentDeck.definitions;
  const survivor = state.match.characters[characterId];
  let equippedArmorTarget: number | null = null;
  let shieldTarget: number | null = null;
  let hasShield = false;

  if (inv?.armor !== undefined && inv.armor !== null) {
    const armorDef =
      defs[inv.armor.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[inv.armor.definitionId];
    const meta: Readonly<Record<string, unknown>> = armorDef?.metadata ?? {};
    if (typeof meta.armorRoll === "number") {
      if (meta.shieldReroll === true) {
        hasShield = true;
        shieldTarget = meta.armorRoll;
      } else {
        equippedArmorTarget = meta.armorRoll;
      }
    }
  }

  for (const item of inv?.hands ?? []) {
    const def = defs[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};
    if (meta.shieldReroll === true) {
      hasShield = true;
      const st = typeof meta.armorRoll === "number" ? meta.armorRoll : 4;
      if (shieldTarget === null || st < shieldTarget) {
        shieldTarget = st;
      }
    }
  }

  const defMods =
    survivor !== undefined
      ? getSurvivorDefenseModifiers(survivor, {
          hasEquippedArmor: equippedArmorTarget !== null,
          equippedArmorTarget,
        })
      : null;
  const bodyArmorTarget = equippedArmorTarget ?? defMods?.baseArmorTarget ?? null;

  const bestArmorTarget =
    bodyArmorTarget !== null && shieldTarget !== null
      ? Math.min(bodyArmorTarget, shieldTarget)
      : (bodyArmorTarget ?? shieldTarget);

  if (bodyArmorTarget !== null && hasShield) {
    return {
      bestArmorTarget,
      hasShield: true,
      armorSummary: `Armadura ${bodyArmorTarget}+ · Escudo (reroll)`,
    };
  }
  if (bodyArmorTarget !== null) {
    return {
      bestArmorTarget,
      hasShield: false,
      armorSummary: `Armadura ${bodyArmorTarget}+`,
    };
  }
  if (shieldTarget !== null) {
    return {
      bestArmorTarget,
      hasShield: true,
      armorSummary: `Escudo ${shieldTarget}+`,
    };
  }
  return {
    bestArmorTarget: null,
    hasShield: false,
    armorSummary: "Sem armadura",
  };
}

/**
 * Coleta as zonas contestadas que exigem escolha de distribuição de ferimentos
 * (2+ sobreviventes visíveis e vivos na mesma zona que receberá 1+ ataque zumbi):
 * - Antes da Fase dos Zumbis: inclui zumbis já na zona E Corredores que entram e atacam na 2ª ação.
 * - Em `pendingExtraActivationWounds`: inclui todos os ataques iminentes da Ativação Extra.
 */
export function collectPendingWoundAllocationZones(
  state: SoloMatchState,
): readonly WoundAllocationZonePrompt[] {
  const isExtraActivation =
    state.pendingExtraActivationWounds !== null && state.pendingExtraActivationWounds !== undefined;
  if (!isExtraActivation && !willEndTurnTriggerZombiesPhase(state)) return [];

  const previewedAttacks = previewPendingWoundAttacks(state);
  if (previewedAttacks.length === 0) return [];

  const survivorsByZone = new Map<ZoneId, WoundAllocationSurvivorOption[]>();
  for (const participant of state.match.participants) {
    const charId = participant.characterId;
    const ch = state.match.characters[charId];
    if (ch === undefined || ch.health <= 0) continue;
    if (isSurvivorEscaped(state, charId)) continue;
    if (state.invisibleSurvivorIds.includes(charId) || ch.rottenActive === true) continue;

    const zoneId =
      state.match.navigation.entities[charId]?.zoneId ??
      ch.zoneId ??
      state.match.missionDefinition.startZoneId;
    const def = state.match.characterDefinitions[charId];
    const armor = summarizeSurvivorArmor(state, charId);
    const list = survivorsByZone.get(zoneId) ?? [];
    list.push({
      characterId: charId,
      name: def?.name ?? participant.displayName,
      health: ch.health,
      maxHealth: ch.maxHealth,
      bestArmorTarget: armor.bestArmorTarget,
      hasShield: armor.hasShield,
      armorSummary: armor.armorSummary,
    });
    survivorsByZone.set(zoneId, list);
  }

  const attacksByZone = new Map<ZoneId, (typeof previewedAttacks)[number][]>();
  for (const atk of previewedAttacks) {
    const list = attacksByZone.get(atk.zoneId) ?? [];
    list.push(atk);
    attacksByZone.set(atk.zoneId, list);
  }

  const prompts: WoundAllocationZonePrompt[] = [];
  const sortedZones = [...attacksByZone.keys()].toSorted((a, b) => a.localeCompare(b));
  for (const zoneId of sortedZones) {
    const survivors = survivorsByZone.get(zoneId) ?? [];
    if (survivors.length < 2) continue;
    const zoneAttacks = attacksByZone.get(zoneId) ?? [];
    if (zoneAttacks.length === 0) continue;

    const countsByType = new Map<string, number>();
    let hasAbomination = false;
    let runnerSecondActionAttacks = 0;
    for (const atk of zoneAttacks) {
      countsByType.set(atk.enemyTypeId, (countsByType.get(atk.enemyTypeId) ?? 0) + 1);
      if (atk.ignoresArmor || atk.enemyTypeId === "abomination") hasAbomination = true;
      if (atk.step === "runner_second_action") runnerSecondActionAttacks += 1;
    }

    const enemyGroups: WoundAllocationEnemyGroup[] = [...countsByType.entries()]
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([typeId, count]) => ({
        typeId,
        label: getEnemyTypeLabelPt(typeId),
        count,
        ignoresArmor: typeId === "abomination",
      }));

    const sortedSurvivors = [...survivors].toSorted((a, b) =>
      a.characterId.localeCompare(b.characterId),
    );
    prompts.push({
      zoneId,
      totalAttacks: zoneAttacks.length,
      hasAbomination,
      ...(runnerSecondActionAttacks > 0 ? { runnerSecondActionAttacks } : {}),
      ...(isExtraActivation ? { isExtraActivation: true } : {}),
      enemyGroups,
      survivors: sortedSurvivors,
    });
  }

  return prompts;
}

function pickDefaultBufferSurvivorId(zone: WoundAllocationZonePrompt): string {
  // Prefere sobrevivente com melhor armadura (menor número no dado) e escudo, depois maior PV.
  const ranked = [...zone.survivors].toSorted((a, b) => {
    const armorA = a.bestArmorTarget ?? 99;
    const armorB = b.bestArmorTarget ?? 99;
    if (armorA !== armorB) return armorA - armorB;
    if (a.hasShield !== b.hasShield) return a.hasShield ? -1 : 1;
    if (a.health !== b.health) return b.health - a.health;
    return a.characterId.localeCompare(b.characterId);
  });
  return ranked[0]?.characterId ?? zone.survivors[0].characterId;
}

export function createDefaultZoneAllocations(
  zones: readonly WoundAllocationZonePrompt[],
): WoundAllocationCountsByZone {
  const result: Record<ZoneId, Readonly<Record<string, number>>> = {};
  for (const zone of zones) {
    const bufferId = pickDefaultBufferSurvivorId(zone);
    const counts: Record<string, number> = {};
    for (const s of zone.survivors) {
      counts[s.characterId] = s.characterId === bufferId ? zone.totalAttacks : 0;
    }
    result[zone.zoneId] = counts;
  }
  return result;
}

export function areAllZoneWoundsAllocated(
  zones: readonly WoundAllocationZonePrompt[],
  countsByZone: WoundAllocationCountsByZone,
): boolean {
  for (const zone of zones) {
    const counts = countsByZone[zone.zoneId];
    if (counts === undefined) return false;
    let total = 0;
    for (const s of zone.survivors) {
      const value = counts[s.characterId] ?? 0;
      if (value < 0) return false;
      total += value;
    }
    if (total !== zone.totalAttacks) return false;
  }
  return zones.length > 0;
}

/**
 * Converte as contagens escolhidas por zona em `woundAllocation` no formato
 * esperado por `resolveZombiesPhase` / `SoloCommand("end_turn")`.
 */
export function buildWoundAllocationMap(
  zones: readonly WoundAllocationZonePrompt[],
  countsByZone: WoundAllocationCountsByZone,
): Readonly<Record<ZoneId, readonly string[]>> {
  const map: Record<ZoneId, readonly string[]> = {};
  for (const zone of zones) {
    const counts = countsByZone[zone.zoneId] ?? {};
    const sequence: string[] = [];
    for (const s of zone.survivors) {
      const count = Math.max(0, Math.floor(counts[s.characterId] ?? 0));
      for (let i = 0; i < count; i += 1) {
        sequence.push(s.characterId);
      }
    }
    if (sequence.length > 0) {
      map[zone.zoneId] = sequence;
    }
  }
  return map;
}
