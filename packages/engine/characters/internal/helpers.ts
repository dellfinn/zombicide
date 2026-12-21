import type { CharacterState, CombatActionType, SkillId } from "../types.ts";

export function hasSkill(survivor: CharacterState, skillId: SkillId): boolean {
  return survivor.unlockedSkillIds.includes(skillId);
}

export function hasUsedOncePerTurn(survivor: CharacterState, skillId: SkillId): boolean {
  return (survivor.usedOncePerTurnSkills ?? []).includes(skillId);
}

export function markUsedOncePerTurn(
  survivor: CharacterState,
  skillId: SkillId,
): readonly SkillId[] {
  const existing = survivor.usedOncePerTurnSkills ?? [];
  if (existing.includes(skillId)) return existing;
  return [...existing, skillId];
}

export function matchesCombatType(
  skillCombatType: CombatActionType | "combat" | undefined,
  actionType: CombatActionType,
): boolean {
  return skillCombatType === "combat" || skillCombatType === actionType;
}
