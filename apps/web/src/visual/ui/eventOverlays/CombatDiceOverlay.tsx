import { X } from "../../icons";
import { OrnateFrame } from "../OrnateFrame";
import { classifyRollOutcomes } from "../uiKitHelpers";
import styles from "../uiKit.module.css";
import { Die3D } from "./Die3D";
import type { CombatDiceOverlayProps } from "./types";

export function CombatDiceOverlay({
  attackerName,
  weaponName,
  accuracy,
  rolls,
  xpGained = 0,
  onClose,
}: CombatDiceOverlayProps) {
  const outcomes = classifyRollOutcomes(rolls, accuracy).map((die, pos) => ({
    value: die.value,
    success: die.success,
    slotId: `combat-die-${pos}-${die.value}`,
    delayMs: pos * 95,
  }));
  const hits = outcomes.filter((o) => o.success).length;

  return (
    <output className={styles.overlayStage} aria-live="polite">
      <div className={styles.combatTrayShell}>
        <OrnateFrame
          variant="bronze"
          padding="md"
          glow={hits > 0}
          className={styles.combatTrayFrame}
        >
          {onClose ? (
            <button
              type="button"
              className={styles.overlayCornerClose}
              onClick={onClose}
              aria-label="Fechar rolagem de combate"
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}

          <div className={styles.combatDiceGrid}>
            {outcomes.map((die) => (
              <div
                key={die.slotId}
                className={styles.combatDieSlot}
                style={{ animationDelay: `${die.delayMs}ms` }}
              >
                <span
                  className={
                    die.success
                      ? `${styles.combatSeal} ${styles.combatSealHit}`
                      : `${styles.combatSeal} ${styles.combatSealMiss}`
                  }
                >
                  {die.success ? "ACERTO" : "ERRO"}
                </span>
                <div className={die.success ? styles.combatDieAuraHit : styles.combatDieAuraMiss}>
                  <Die3D value={die.value} variant={die.success ? "hit" : "miss"} size={68} />
                </div>
              </div>
            ))}
          </div>
        </OrnateFrame>

        {/* Fita inferior escura com resumo */}
        <div className={styles.combatSummaryRibbon}>
          <span className={styles.combatRibbonText}>
            {attackerName.toUpperCase()} · {weaponName.toUpperCase()} ({accuracy}+)
          </span>
          <span className={styles.combatRibbonArrow}>→</span>
          <span className={styles.combatRibbonHits}>
            {hits} ACERTO{hits === 1 ? "" : "S"}
          </span>
          {xpGained > 0 ? <span className={styles.combatRibbonXp}>· +{xpGained} XP</span> : null}
        </div>
      </div>
    </output>
  );
}
