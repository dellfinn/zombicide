import type { SkillId } from "../../characters/index.ts";
import {
  compareIds,
  getAccessibleZones,
  getDistance,
  hasLineOfSight,
  type NavigationGraph,
  type ZoneId,
} from "../../navigation/index.ts";
import { sortImmutable } from "../sortHelper.ts";
import type { SoloMatchState } from "../types.ts";
import { isSurvivorEscaped } from "./stateSync.ts";

export type ActivatableSkillTargeting = "zone" | "self" | "ally" | "door";

export interface SkillTargetResolution {
  readonly apCost: number;
  readonly targeting: ActivatableSkillTargeting;
  readonly validTargetZoneIds: readonly ZoneId[];
  readonly noTargetReason: string;
}

function findZonesByOpenSteps(
  graph: NavigationGraph,
  originZoneId: ZoneId,
  minSteps: number,
  maxSteps: number,
  zombieZones: ReadonlySet<ZoneId>,
): readonly ZoneId[] {
  const found = new Set<ZoneId>();
  const visited = new Set<ZoneId>([originZoneId]);
  let frontier: ZoneId[] = [originZoneId];

  for (let step = 1; step <= maxSteps; step++) {
    const nextFrontier: ZoneId[] = [];
    for (const current of frontier) {
      for (const neighbor of getAccessibleZones(graph, current)) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        if (step >= minSteps) found.add(neighbor);
        if (!zombieZones.has(neighbor)) nextFrontier.push(neighbor);
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) break;
  }
  return sortImmutable([...found], compareIds);
}

export function resolveMovementSkillTargets(
  skillId: SkillId,
  graph: NavigationGraph,
  originZone: ZoneId,
  zombieCountByZone: Readonly<Record<ZoneId, number>>,
  zombieZones: ReadonlySet<ZoneId>,
  zombiesInOrigin: number,
): SkillTargetResolution | null {
  if (
    skillId === "bloodlust_melee" ||
    skillId === "bloodlust_ranged" ||
    skillId === "bloodlust_magic" ||
    skillId === "bloodlust_combat" ||
    skillId === "charge"
  ) {
    const reachable = findZonesByOpenSteps(graph, originZone, 1, 2, zombieZones);
    return {
      apCost: skillId === "charge" ? 0 : 1,
      targeting: "zone",
      validTargetZoneIds: reachable.filter((z) => (zombieCountByZone[z] ?? 0) > 0),
      noTargetReason: "Nenhum zumbi acessível a 1–2 zonas de distância.",
    };
  }
  if (skillId === "sprint") {
    return {
      apCost: 1,
      targeting: "zone",
      validTargetZoneIds: findZonesByOpenSteps(graph, originZone, 2, 3, zombieZones),
      noTargetReason: "Nenhuma zona acessível a 2–3 zonas de distância.",
    };
  }
  if (skillId === "jump") {
    const zones = Object.keys(graph.zones).filter((z) => {
      if (z === originZone) return false;
      const dist = getDistance(graph, originZone, z);
      return dist === 2 && hasLineOfSight(graph, originZone, z, { maxRange: 2 });
    });
    return {
      apCost: 1 + zombiesInOrigin,
      targeting: "zone",
      validTargetZoneIds: sortImmutable(zones, compareIds),
      noTargetReason: "Nenhuma zona a distância 2 com linha de visão.",
    };
  }
  return null;
}

function hasInjuredSurvivorInZone(state: SoloMatchState, originZone: ZoneId): boolean {
  return state.match.participants.some((p) => {
    const ch = state.match.characters[p.characterId];
    const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch?.zoneId;
    return (
      ch !== undefined &&
      ch.health > 0 &&
      ch.health < ch.maxHealth &&
      !isSurvivorEscaped(state.match.mission, p.characterId) &&
      z === originZone
    );
  });
}

function resolveSupportSkillTargets(
  skillId: SkillId,
  state: SoloMatchState,
  targetCharId: string,
  originZone: ZoneId,
): SkillTargetResolution | null {
  if (skillId === "medic") {
    return {
      apCost: 0,
      targeting: "ally",
      validTargetZoneIds: hasInjuredSurvivorInZone(state, originZone) ? [originZone] : [],
      noTargetReason: "Nenhum sobrevivente ferido na mesma zona.",
    };
  }
  if (skillId === "born_leader") {
    const hasAlly = state.match.participants.some(
      (p) =>
        p.characterId !== targetCharId &&
        (state.match.characters[p.characterId]?.health ?? 0) > 0 &&
        !isSurvivorEscaped(state.match.mission, p.characterId),
    );
    return {
      apCost: 0,
      targeting: "ally",
      validTargetZoneIds: hasAlly ? [originZone] : [],
      noTargetReason: "Nenhum aliado vivo para receber a ação.",
    };
  }
  if (skillId === "lock_it_down") {
    const hasOpenDoor = Object.values(state.match.navigation.graph.doors).some(
      (d) => d.state === "open" && (d.zones[0] === originZone || d.zones[1] === originZone),
    );
    return {
      apCost: 1,
      targeting: "door",
      validTargetZoneIds: hasOpenDoor ? [originZone] : [],
      noTargetReason: "Nenhuma porta aberta adjacente para fechar.",
    };
  }
  return null;
}

export function resolveUtilitySkillTargets(
  skillId: SkillId,
  state: SoloMatchState,
  targetCharId: string,
  originZone: ZoneId,
  zombieCountByZone: Readonly<Record<ZoneId, number>>,
  zombiesInOrigin: number,
): SkillTargetResolution {
  const graph = state.match.navigation.graph;
  if (skillId === "shove") {
    return {
      apCost: 0,
      targeting: "zone",
      validTargetZoneIds: zombiesInOrigin > 0 ? getAccessibleZones(graph, originZone) : [],
      noTargetReason:
        zombiesInOrigin === 0
          ? "Nenhum zumbi na sua zona para empurrar."
          : "Nenhuma zona adjacente aberta para empurrar.",
    };
  }
  if (skillId === "taunt") {
    const visible = Object.keys(zombieCountByZone).filter(
      (z) => z !== originZone && hasLineOfSight(graph, originZone, z),
    );
    return {
      apCost: 0,
      targeting: "zone",
      validTargetZoneIds: sortImmutable(visible, compareIds),
      noTargetReason: "Nenhum zumbi visível em outra zona.",
    };
  }
  if (skillId === "loud") {
    return { apCost: 0, targeting: "self", validTargetZoneIds: [originZone], noTargetReason: "" };
  }
  return (
    resolveSupportSkillTargets(skillId, state, targetCharId, originZone) ?? {
      apCost: 0,
      targeting: "self",
      validTargetZoneIds: [],
      noTargetReason: "Habilidade ainda não disponível para ativação manual.",
    }
  );
}
