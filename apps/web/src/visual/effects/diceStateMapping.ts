import type {
  ClassifiedDie,
  DiceRollClassification,
  DiceTrayCombatSummary,
  DiceTraySummaryView,
} from "./types";

export type { DiceRollClassification, DiceTraySummaryView };

/**
 * Classificação determinística dos dados confirmados pelo servidor.
 * Preserva exatamente a ordem e os valores recebidos; nunca sorteia resultados.
 */
export function classifyDiceRolls(
  rolls: readonly number[],
  threshold: number,
  expectedHits?: number,
  effectiveRolls?: readonly number[],
  sides: number = 6,
): DiceRollClassification {
  const safeSides = Number.isInteger(sides) && sides >= 2 ? sides : 6;
  const dice: ClassifiedDie[] = rolls.map((value, index) => {
    const effectiveValue =
      effectiveRolls !== undefined && index < effectiveRolls.length ? effectiveRolls[index] : value;
    const isHit = effectiveValue >= threshold;
    return {
      index,
      value,
      effectiveValue,
      isHit,
      isMaxFace: value >= safeSides,
      isMinFace: value <= 1,
      outcome: isHit ? "hit" : "miss",
    };
  });

  const computedHits = dice.reduce((acc, die) => acc + (die.isHit ? 1 : 0), 0);
  const serverHits = expectedHits ?? computedHits;

  return {
    dice,
    threshold,
    sides: safeSides,
    computedHits,
    serverHits,
    hitsMatchServer: computedHits === serverHits,
    totalDice: dice.length,
  };
}

/**
 * Gera uma face intermediária puramente cosmética e determinística durante a animação
 * de giro na bandeja de dados, sem usar Math.random().
 */
export function getDeterministicSpinFace(
  dieIndex: number,
  step: number,
  finalValue: number,
  sides: number = 6,
): number {
  const safeSides = Number.isInteger(sides) && sides >= 2 ? sides : 6;
  const offset = Math.abs(Math.floor(dieIndex * 3 + step * 5 + finalValue));
  return (offset % safeSides) + 1;
}

function formatEliminatedLabel(combatSummary: DiceTrayCombatSummary): string | null {
  if (combatSummary.eliminatedNames && combatSummary.eliminatedNames.length > 0) {
    return combatSummary.eliminatedNames.length === 1
      ? `Eliminado: ${combatSummary.eliminatedNames[0]}`
      : `Eliminados (${combatSummary.eliminatedNames.length}): ${combatSummary.eliminatedNames.join(", ")}`;
  }
  if (combatSummary.eliminatedCount > 0) {
    return combatSummary.eliminatedCount === 1
      ? "1 eliminado"
      : `${combatSummary.eliminatedCount} eliminados`;
  }
  return null;
}

/**
 * Formata o estado visual e o resumo da bandeja unificada de dados (combate ou porta).
 */
export function formatDiceTraySummary(
  classification: DiceRollClassification,
  combatSummary?: DiceTrayCombatSummary,
  isRolling: boolean = false,
): DiceTraySummaryView {
  const thresholdLabel = `${classification.threshold}+`;
  const hits = classification.serverHits;
  const hitsLabel = hits === 1 ? "1 acerto" : `${hits} acertos`;

  if (!combatSummary) {
    const succeeded = hits > 0;
    return {
      frameVariant: isRolling || succeeded ? "bronze" : "crimson",
      showGlow: !isRolling && succeeded,
      thresholdLabel,
      hitsLabel,
      damageLabel: null,
      eliminatedLabel: null,
      xpLabel: null,
      armorBlocked: false,
    };
  }

  const isSuccess = hits > 0 && !combatSummary.armorBlocked;
  const damageLabel = combatSummary.armorBlocked
    ? "Bloqueado por armadura (0 de dano)"
    : `${combatSummary.totalDamage} de dano`;

  return {
    frameVariant: isRolling || isSuccess ? "bronze" : "crimson",
    showGlow: !isRolling && isSuccess,
    thresholdLabel,
    hitsLabel,
    damageLabel,
    eliminatedLabel: formatEliminatedLabel(combatSummary),
    xpLabel: `+${combatSummary.xpGained} XP`,
    armorBlocked: combatSummary.armorBlocked,
  };
}
