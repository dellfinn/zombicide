/* oxlint-disable max-lines, max-lines-per-function -- Regras oficiais de progressão de XP, transições de Danger Level e escolha de skills */
import { DANGER_THRESHOLDS, isDangerAtLeast } from "./characters.ts";
import { CORE_SURVIVOR_DEFINITIONS, getCoreSurvivorSkillTree } from "./core-survivors.ts";
import { getSkillMetadata } from "./skills-registry.ts";
import type {
  AwardXpResult,
  CharacterState,
  CoreSurvivorId,
  DangerLevel,
  PendingSkillChoice,
  SelectTierSkillResult,
  SkillId,
  SkillTierWithChoice,
  SurvivorSkillTree,
  TypedFreeActionKind,
} from "./types.ts";

/**
 * Converte XP em Danger Level conforme o manual Black Plague (p. 16):
 * 0–6 -> blue, 7–18 -> yellow, 19–42 -> orange, 43+ -> red.
 */
export function getDangerLevelForXp(xp: number): DangerLevel {
  if (xp >= DANGER_THRESHOLDS.red) return "red";
  if (xp >= DANGER_THRESHOLDS.orange) return "orange";
  if (xp >= DANGER_THRESHOLDS.yellow) return "yellow";
  return "blue";
}

/**
 * Calcula o mapa inicial de ações livres tipadas para um conjunto de skills desbloqueadas.
 */
export function computeTypedFreeActionsFromSkills(
  unlockedSkillIds: readonly string[],
): Readonly<Partial<Record<TypedFreeActionKind, number>>> {
  const counts: Partial<Record<TypedFreeActionKind, number>> = {};
  for (const id of unlockedSkillIds) {
    const meta = getSkillMetadata(id);
    if (meta?.typedFreeAction) {
      counts[meta.typedFreeAction] = (counts[meta.typedFreeAction] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Cria um CharacterState inicializado segundo as regras de Black Plague para um dos
 * 6 sobreviventes core (desbloqueia a skill Blue, prepara ações livres tipadas do turno
 * e aplica eventuais transições caso `xp` inicial seja > 0).
 */
export function createSurvivorState(
  survivorId: CoreSurvivorId,
  input: {
    readonly controllerId: string;
    readonly zoneId: string;
    readonly xp?: number;
    readonly pressureLevel?: number;
  },
): CharacterState {
  const def = CORE_SURVIVOR_DEFINITIONS[survivorId];
  const tree = def.skillTree!;
  const baseState: CharacterState = {
    characterId: def.id,
    controllerId: input.controllerId,
    zoneId: input.zoneId,
    health: def.maxHealth,
    maxHealth: def.maxHealth,
    xp: 0,
    dangerLevel: "blue",
    actionsRemaining: def.baseActionsPerTurn,
    unlockedSkillIds: [tree.blue],
    conditions: [],
    pressureLevel: Math.max(0, input.pressureLevel ?? 0),
    selectedTierSkills: {},
    pendingSkillChoices: [],
    typedFreeActionsRemaining: computeTypedFreeActionsFromSkills([tree.blue]),
    usedOncePerTurnSkills: [],
    rottenActive: false,
    toughUsedThisZombiePhase: false,
    bornLeaderBonusActions: 0,
    pendingHitAndRunMoves: 0,
    pendingBlitzMoves: 0,
  };

  const initialXp = Math.max(0, Math.floor(input.xp ?? 0));
  if (initialXp > 0) {
    return awardSurvivorXp(baseState, initialXp, tree).survivor;
  }
  return baseState;
}

/**
 * Reinicia os recursos por turno de um sobrevivente no início de sua ativação:
 * - AP base (3) + Yellow (+1 se `plus_1_action` desbloqueado) + `bornLeaderBonusActions`
 * - Ações livres tipadas (nunca misturadas ao pool genérico de AP)
 * - Limpa usos "once per turn" e movimentos pendentes de turno anterior.
 */
export function startSurvivorTurn(
  survivor: CharacterState,
  baseActionsPerTurn = 3,
): CharacterState {
  const hasYellowPlusOne =
    survivor.unlockedSkillIds.includes("plus_1_action") ||
    isDangerAtLeast(survivor.dangerLevel, "yellow");
  const bornLeaderBonus = Math.max(0, survivor.bornLeaderBonusActions ?? 0);
  const actionsRemaining = baseActionsPerTurn + (hasYellowPlusOne ? 1 : 0) + bornLeaderBonus;

  return {
    ...survivor,
    actionsRemaining,
    typedFreeActionsRemaining: computeTypedFreeActionsFromSkills(survivor.unlockedSkillIds),
    usedOncePerTurnSkills: [],
    bornLeaderBonusActions: 0,
    pendingHitAndRunMoves: 0,
    pendingBlitzMoves: 0,
  };
}

/**
 * Concede XP a um sobrevivente seguindo exatamente o manual Black Plague (pp. 16 e 51):
 * - Cruzar Blue -> Yellow (`prevXp < 7 && newXp >= 7`) concede `immediateBonusActions: 1`
 *   e credita `+1 AP` imediatamente no turno atual, desbloqueando `plus_1_action`.
 * - Cruzar para Orange (`>= 19`) ou Red (`>= 43`) abre `pendingSkillChoices` (1-de-2 no Orange;
 *   1-de-3 no Red) sem escolher silenciosamente.
 * - Suporta saltos múltiplos (ex.: 5 -> 20 ou 5 -> 45) em uma única chamada.
 */
export function awardSurvivorXp(
  survivor: CharacterState,
  deltaXp: number,
  customTree?: SurvivorSkillTree,
): AwardXpResult {
  const previousXp = survivor.xp;
  const previousDangerLevel = getDangerLevelForXp(previousXp);

  if (!Number.isInteger(deltaXp) || deltaXp <= 0) {
    return {
      survivor,
      previousXp,
      newXp: previousXp,
      previousDangerLevel,
      newDangerLevel: previousDangerLevel,
      crossedLevels: [],
      immediateBonusActions: 0,
      newlyUnlockedSkillIds: [],
      pendingSkillChoices: survivor.pendingSkillChoices ?? [],
    };
  }

  const tree = customTree ?? getCoreSurvivorSkillTree(survivor.characterId);
  const newXp = previousXp + deltaXp;
  const newDangerLevel = getDangerLevelForXp(newXp);

  const crossedLevels: DangerLevel[] = [];
  const newlyUnlockedSkillIds: SkillId[] = [];
  const unlockedSet = new Set<string>(survivor.unlockedSkillIds);
  const selectedTierSkills = survivor.selectedTierSkills ?? {};
  const pendingChoices: PendingSkillChoice[] = [...(survivor.pendingSkillChoices ?? [])];

  let immediateBonusActions = 0;

  // Transição Blue -> Yellow
  if (previousXp < DANGER_THRESHOLDS.yellow && newXp >= DANGER_THRESHOLDS.yellow) {
    crossedLevels.push("yellow");
    immediateBonusActions = 1;
    const yellowSkill: SkillId = tree?.yellow ?? "plus_1_action";
    if (!unlockedSet.has(yellowSkill)) {
      unlockedSet.add(yellowSkill);
      newlyUnlockedSkillIds.push(yellowSkill);
    }
  }

  // Transição para Orange (1 de 2 opções)
  if (previousXp < DANGER_THRESHOLDS.orange && newXp >= DANGER_THRESHOLDS.orange) {
    crossedLevels.push("orange");
    const alreadySelected = selectedTierSkills.orange !== undefined;
    const alreadyPending = pendingChoices.some((choice) => choice.tier === "orange");
    if (tree && !alreadySelected && !alreadyPending) {
      pendingChoices.push({
        tier: "orange",
        options: [...tree.orange],
      });
    }
  }

  // Transição para Red (1 de 3 opções)
  if (previousXp < DANGER_THRESHOLDS.red && newXp >= DANGER_THRESHOLDS.red) {
    crossedLevels.push("red");
    const alreadySelected = selectedTierSkills.red !== undefined;
    const alreadyPending = pendingChoices.some((choice) => choice.tier === "red");
    if (tree && !alreadySelected && !alreadyPending) {
      pendingChoices.push({
        tier: "red",
        options: [...tree.red],
      });
    }
  }

  const nextSurvivor: CharacterState = {
    ...survivor,
    xp: newXp,
    dangerLevel: newDangerLevel,
    actionsRemaining: survivor.actionsRemaining + immediateBonusActions,
    unlockedSkillIds: [...unlockedSet],
    selectedTierSkills,
    pendingSkillChoices: pendingChoices,
  };

  return {
    survivor: nextSurvivor,
    previousXp,
    newXp,
    previousDangerLevel,
    newDangerLevel,
    crossedLevels,
    immediateBonusActions,
    newlyUnlockedSkillIds,
    pendingSkillChoices: pendingChoices,
  };
}

/**
 * Seleciona e desbloqueia a skill escolhida pelo jogador ao atingir Orange (1-de-2)
 * ou Red (1-de-3), validando tier atingido, exclusividade de escolha e pertencimento
 * à árvore oficial do sobrevivente.
 *
 * Se a skill escolhida conceder uma ação livre tipada, ela é creditada imediatamente
 * para uso no turno atual (manual Black Plague, p. 51).
 */
export function selectTierSkill(
  survivor: CharacterState,
  tier: SkillTierWithChoice,
  skillId: SkillId,
  customTree?: SurvivorSkillTree,
): SelectTierSkillResult {
  const tree = customTree ?? getCoreSurvivorSkillTree(survivor.characterId);
  if (!tree) {
    return {
      ok: false,
      errorCode: "UNKNOWN_SURVIVOR_TREE",
      message: `Árvore de habilidades não encontrada para o sobrevivente "${survivor.characterId}".`,
    };
  }

  const currentDanger = getDangerLevelForXp(survivor.xp);
  if (!isDangerAtLeast(currentDanger, tier)) {
    return {
      ok: false,
      errorCode: "TIER_NOT_REACHED",
      message: `Sobrevivente "${survivor.characterId}" está no nível ${currentDanger} e ainda não atingiu ${tier}.`,
    };
  }

  const selected = survivor.selectedTierSkills ?? {};
  if (selected[tier] !== undefined) {
    return {
      ok: false,
      errorCode: "TIER_ALREADY_SELECTED",
      message: `Sobrevivente "${survivor.characterId}" já escolheu a habilidade do tier ${tier} (${selected[tier]}).`,
    };
  }

  const validOptions = tree[tier];
  if (!validOptions.includes(skillId)) {
    return {
      ok: false,
      errorCode: "INVALID_SKILL_FOR_TIER",
      message: `Habilidade "${skillId}" não pertence às opções oficiais de ${survivor.characterId} no tier ${tier}.`,
    };
  }

  const unlockedSet = new Set<string>([...survivor.unlockedSkillIds, skillId]);

  const nextSelected: Readonly<Partial<Record<SkillTierWithChoice, SkillId>>> = {
    ...selected,
    [tier]: skillId,
  };

  const remainingPendingChoices = (survivor.pendingSkillChoices ?? []).filter(
    (choice) => choice.tier !== tier,
  );

  // Se a skill concede ação livre tipada, credita imediatamente no turno atual (p. 51)
  const meta = getSkillMetadata(skillId);
  let nextTypedFreeActions = survivor.typedFreeActionsRemaining;
  if (meta?.typedFreeAction) {
    const currentCount = nextTypedFreeActions?.[meta.typedFreeAction] ?? 0;
    nextTypedFreeActions = {
      ...nextTypedFreeActions,
      [meta.typedFreeAction]: currentCount + 1,
    };
  }

  const nextSurvivor: CharacterState = {
    ...survivor,
    dangerLevel: currentDanger,
    unlockedSkillIds: [...unlockedSet],
    selectedTierSkills: nextSelected,
    pendingSkillChoices: remainingPendingChoices,
    ...(nextTypedFreeActions ? { typedFreeActionsRemaining: nextTypedFreeActions } : {}),
  };

  return {
    ok: true,
    survivor: nextSurvivor,
    tier,
    selectedSkillId: skillId,
    remainingPendingChoices,
  };
}
