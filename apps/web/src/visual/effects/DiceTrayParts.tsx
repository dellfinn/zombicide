import { Shield, Skull, Sparkles, Target } from "../icons";
import styles from "./DiceTrayOverlay.module.css";
import {
  getDeterministicSpinFace,
  type DiceRollClassification,
  type DiceTraySummary,
} from "./stateMapping";
import type { DiceTrayCombatSummary } from "./types";

const D6_PIP_COORDS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[18, 18]],
  2: [
    [10, 10],
    [26, 26],
  ],
  3: [
    [10, 10],
    [18, 18],
    [26, 26],
  ],
  4: [
    [10, 10],
    [26, 10],
    [10, 26],
    [26, 26],
  ],
  5: [
    [10, 10],
    [26, 10],
    [18, 18],
    [10, 26],
    [26, 26],
  ],
  6: [
    [10, 9],
    [26, 9],
    [10, 18],
    [26, 18],
    [10, 27],
    [26, 27],
  ],
};

export function DieFaceSvg({ value, sides }: { readonly value: number; readonly sides: number }) {
  const pips = sides === 6 ? D6_PIP_COORDS[value] : undefined;
  if (pips) {
    return (
      <svg className={styles.dieSvg} viewBox="0 0 36 36" aria-hidden="true">
        {pips.map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3.2} fill="currentColor" />
        ))}
      </svg>
    );
  }
  return (
    <svg className={styles.dieSvg} viewBox="0 0 36 36" aria-hidden="true">
      <text
        x="18"
        y="23"
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fill="currentColor"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {value}
      </text>
    </svg>
  );
}

export function DiceFallback2DGrid({
  classification,
  rollsSignature,
  isRolling,
  spinStep,
}: {
  readonly classification: DiceRollClassification;
  readonly rollsSignature: string;
  readonly isRolling: boolean;
  readonly spinStep: number;
}) {
  return (
    <div className={styles.felt2D}>
      {classification.dice.map((die) => {
        const shownValue = isRolling
          ? getDeterministicSpinFace(die.index, spinStep, die.value, classification.sides)
          : die.value;
        const dieClasses = [styles.die];
        if (isRolling) dieClasses.push(styles.dieRolling);
        else if (die.isHit) {
          dieClasses.push(styles.dieHit);
          if (die.isMaxFace) dieClasses.push(styles.dieCritical);
        } else dieClasses.push(styles.dieMiss);

        return (
          <div
            key={`${rollsSignature}-${die.index}`}
            className={styles.dieSlot}
            data-die-index={die.index}
            data-die-value={die.value}
            data-die-outcome={die.outcome}
          >
            <div
              className={dieClasses.join(" ")}
              aria-label={`Dado ${die.index + 1}: ${die.value} (${die.isHit ? "acerto" : "erro"})`}
            >
              <DieFaceSvg value={shownValue} sides={classification.sides} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DiceOutcomeRow({
  classification,
  rollsSignature,
  isRolling,
}: {
  readonly classification: DiceRollClassification;
  readonly rollsSignature: string;
  readonly isRolling: boolean;
}) {
  return (
    <div className={styles.outcomeRow} aria-label="Resultado dos dados">
      {classification.dice.map((die) => (
        <div
          key={`${rollsSignature}-chip-${die.index}`}
          className={styles.outcomeChip}
          data-die-index={die.index}
          data-die-value={die.value}
          data-die-outcome={die.outcome}
          aria-label={`Dado ${die.index + 1}: ${die.value} (${die.isHit ? "acerto" : "erro"})`}
        >
          <span
            className={
              isRolling
                ? `${styles.outcomePill} ${styles.outcomePillRolling}`
                : die.isHit
                  ? `${styles.outcomePill} ${styles.outcomePillHit}`
                  : `${styles.outcomePill} ${styles.outcomePillMiss}`
            }
          >
            {isRolling ? "ROLANDO" : die.isHit ? "ACERTO" : "ERRO"}
          </span>
          <span
            className={`${styles.dieBadge} ${
              isRolling
                ? styles.dieBadgeRolling
                : die.isHit
                  ? styles.dieBadgeHit
                  : styles.dieBadgeMiss
            }`}
          >
            {isRolling ? "…" : die.isHit ? `✓ ${die.value}` : `✕ ${die.value}`}
          </span>
        </div>
      ))}
    </div>
  );
}

function CombatSummaryBadges({ summary }: { readonly summary: DiceTraySummary }) {
  const hasDamage = summary.damageLabel !== null && summary.damageLabel !== "";
  const hasEliminated = summary.eliminatedLabel !== null && summary.eliminatedLabel !== "";
  const hasXp = summary.xpLabel !== null && summary.xpLabel !== "";
  return (
    <>
      <span className={styles.statBadge}>
        <Target size={11} color="#fde68a" aria-hidden="true" />
        {summary.hitsLabel}
      </span>
      {hasDamage && (
        <span
          className={
            summary.armorBlocked ? `${styles.statBadge} ${styles.armorBadge}` : styles.statBadge
          }
        >
          <Shield size={11} aria-hidden="true" />
          {summary.damageLabel}
        </span>
      )}
      {hasEliminated && (
        <span className={`${styles.statBadge} ${styles.eliminatedBadge}`}>
          <Skull size={11} aria-hidden="true" />
          {summary.eliminatedLabel}
        </span>
      )}
      {hasXp && (
        <span className={`${styles.statBadge} ${styles.xpBadge}`}>
          <Sparkles size={11} aria-hidden="true" />
          {summary.xpLabel}
        </span>
      )}
    </>
  );
}

export function CombatSummaryRibbon({
  combatSummary,
  summary,
  isRolling,
}: {
  readonly combatSummary: DiceTrayCombatSummary;
  readonly summary: DiceTraySummary;
  readonly isRolling: boolean;
}) {
  return (
    <div className={styles.summaryRibbon} aria-label="Resumo do combate">
      <span className={styles.ribbonPrimary}>
        {combatSummary.weaponName.toUpperCase()} ({summary.thresholdLabel})
      </span>
      <span className={styles.ribbonDot}>·</span>
      {isRolling ? (
        <span className={styles.statBadge}>Rolando dados…</span>
      ) : (
        <CombatSummaryBadges summary={summary} />
      )}
    </div>
  );
}
