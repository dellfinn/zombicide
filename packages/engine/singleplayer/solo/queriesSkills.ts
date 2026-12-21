import { getSkillMetadata, type CharacterState, type SkillId } from "../../characters/index.ts";
import type { ZoneId } from "../../navigation/index.ts";
import type { SoloMatchState } from "../types.ts";
import {
  resolveMovementSkillTargets,
  resolveUtilitySkillTargets,
  type ActivatableSkillTargeting,
  type SkillTargetResolution,
} from "./queriesSkillTargets.ts";
import { computeZombieCountByZone, getActiveParticipant, isSurvivorEscaped } from "./stateSync.ts";

export type { ActivatableSkillTargeting } from "./queriesSkillTargets.ts";

export interface ActivatableSkillInfo {
  readonly skillId: SkillId;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly apCost: number;
  readonly oncePerTurn: boolean;
  readonly usedThisTurn: boolean;
  readonly targeting: ActivatableSkillTargeting;
  readonly validTargetZoneIds: readonly ZoneId[];
  readonly enabled: boolean;
  readonly disabledReason: string | null;
}

const SHORT_SKILL_LABELS: Partial<Record<SkillId, string>> = {
  charge: "INVESTIDA",
  sprint: "CORRIDA",
  jump: "SALTO",
  shove: "EMPURRÃO",
  taunt: "PROVOCAR",
  loud: "BARULHO",
  medic: "CURAR",
  born_leader: "LÍDER",
  lifesaver: "RESGATE",
  lock_it_down: "TRANCAR",
};

function buildShortSkillLabel(skillId: SkillId, namePt: string): string {
  if (skillId.startsWith("bloodlust_")) return "SEDE";
  return SHORT_SKILL_LABELS[skillId] ?? namePt.split(":")[0].trim().slice(0, 10).toUpperCase();
}

function resolveSkillDisabledReason(
  isActiveTurn: boolean,
  usedThisTurn: boolean,
  actionsRemaining: number,
  resolved: SkillTargetResolution,
): string | null {
  if (!isActiveTurn) return "Aguarde o seu turno.";
  if (usedThisTurn) return "Habilidade já usada neste turno.";
  if (actionsRemaining < resolved.apCost) {
    return `Requer ${resolved.apCost} PA (restam ${actionsRemaining}).`;
  }
  if (resolved.validTargetZoneIds.length === 0) return resolved.noTargetReason;
  return null;
}

function buildSkillInfoRecord(
  meta: NonNullable<ReturnType<typeof getSkillMetadata>>,
  resolved: SkillTargetResolution,
  usedThisTurn: boolean,
  disabledReason: string | null,
): ActivatableSkillInfo {
  return {
    skillId: meta.id,
    name: meta.namePt,
    shortLabel: buildShortSkillLabel(meta.id, meta.namePt),
    description: meta.description,
    apCost: resolved.apCost,
    oncePerTurn: Boolean(meta.oncePerTurn),
    usedThisTurn,
    targeting: resolved.targeting,
    validTargetZoneIds: resolved.validTargetZoneIds,
    enabled: disabledReason === null,
    disabledReason,
  };
}

function buildActivatableSkillInfo(params: {
  readonly rawSkillId: string;
  readonly state: SoloMatchState;
  readonly survivor: CharacterState;
  readonly targetCharId: string;
  readonly originZone: ZoneId;
  readonly isActiveTurn: boolean;
  readonly zombieCountByZone: Readonly<Record<ZoneId, number>>;
  readonly zombieZones: ReadonlySet<ZoneId>;
  readonly zombiesInOrigin: number;
  readonly usedSet: ReadonlySet<SkillId>;
}): ActivatableSkillInfo | null {
  const { rawSkillId, state, survivor, targetCharId, originZone, isActiveTurn, usedSet } = params;
  const meta = getSkillMetadata(rawSkillId);
  if (meta?.trigger !== "active_action") return null;
  if (meta.id === "is_that_all_youve_got" || meta.id === "break_in") return null;

  const usedThisTurn = meta.oncePerTurn === true && usedSet.has(meta.id);
  const resolved =
    resolveMovementSkillTargets(
      meta.id,
      state.match.navigation.graph,
      originZone,
      params.zombieCountByZone,
      params.zombieZones,
      params.zombiesInOrigin,
    ) ??
    resolveUtilitySkillTargets(
      meta.id,
      state,
      targetCharId,
      originZone,
      params.zombieCountByZone,
      params.zombiesInOrigin,
    );
  const disabledReason = resolveSkillDisabledReason(
    isActiveTurn,
    usedThisTurn,
    survivor.actionsRemaining,
    resolved,
  );
  return buildSkillInfoRecord(meta, resolved, usedThisTurn, disabledReason);
}

/**
 * Retorna as habilidades ativas (`trigger === 'active_action'`) desbloqueadas pelo
 * sobrevivente, com custo de PA, zonas válidas e motivo de bloqueio.
 */
export function getActivatableSkills(
  state: SoloMatchState,
  characterId?: string,
): readonly ActivatableSkillInfo[] {
  const activeParticipant = getActiveParticipant(state);
  const targetCharId = characterId ?? activeParticipant.characterId;
  const survivor = state.match.characters[targetCharId];
  if (
    survivor === undefined ||
    survivor.health <= 0 ||
    isSurvivorEscaped(state.match.mission, targetCharId)
  ) {
    return [];
  }
  const originZone = state.match.navigation.entities[targetCharId]?.zoneId ?? survivor.zoneId;
  if (originZone.length === 0) return [];

  const isActiveTurn =
    state.match.mission.status === "in_progress" && activeParticipant.characterId === targetCharId;
  const zombieCountByZone = computeZombieCountByZone(state.match.enemies);
  const zombieZones = new Set<ZoneId>(Object.keys(zombieCountByZone));
  const zombiesInOrigin = zombieCountByZone[originZone] ?? 0;
  const usedSet = new Set(survivor.usedOncePerTurnSkills ?? []);

  const result: ActivatableSkillInfo[] = [];
  for (const rawSkillId of survivor.unlockedSkillIds) {
    const info = buildActivatableSkillInfo({
      rawSkillId,
      state,
      survivor,
      targetCharId,
      originZone,
      isActiveTurn,
      zombieCountByZone,
      zombieZones,
      zombiesInOrigin,
      usedSet,
    });
    if (info !== null) result.push(info);
  }
  return result;
}
