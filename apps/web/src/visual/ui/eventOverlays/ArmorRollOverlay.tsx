import { Flame, Shield } from "../../icons";
import { OrnateButton } from "../OrnateButton";
import { OrnateFrame } from "../OrnateFrame";
import { classifyRollOutcomes } from "../uiKitHelpers";
import styles from "../uiKit.module.css";
import { Die3D } from "./Die3D";
import type { ArmorRollOverlayProps } from "./types";

export function ArmorRollOverlay({
  survivorName,
  armorTarget,
  rolls,
  currentHealth,
  canRerollWithShield = false,
  onRerollShield,
  onAccept,
}: ArmorRollOverlayProps) {
  const outcomes = classifyRollOutcomes(rolls, armorTarget).map((die, pos) => ({
    value: die.value,
    success: die.success,
    slotId: `armor-die-${pos}-${die.value}`,
    delayMs: pos * 100,
  }));
  const wounds = outcomes.filter((o) => !o.success).length;
  const isFatal = currentHealth !== undefined && wounds >= currentHealth && wounds > 0;

  return (
    <dialog
      open
      className={styles.overlayStage}
      aria-label={`Rolagem de armadura de ${survivorName}`}
      style={{
        border: "none",
        padding: 0,
        margin: 0,
        background: "transparent",
        maxWidth: "none",
        maxHeight: "none",
        color: "inherit",
      }}
    >
      <div className={styles.armorModalShell}>
        <div className={styles.armorTitlePlaque}>
          ATAQUE ZUMBI · ARMADURA DE {survivorName.toUpperCase()} ({armorTarget}+)
        </div>

        <OrnateFrame variant="bronze" padding="lg" glow className={styles.armorModalFrame}>
          <div className={styles.armorCardsRow}>
            {outcomes.map((die) => (
              <div
                key={die.slotId}
                className={
                  die.success
                    ? `${styles.armorDieCard} ${styles.armorDieCardBlocked}`
                    : `${styles.armorDieCard} ${styles.armorDieCardWound}`
                }
                style={{ animationDelay: `${die.delayMs}ms` }}
              >
                <Die3D value={die.value} variant={die.success ? "blocked" : "wound"} size={74} />
                <span
                  className={
                    die.success
                      ? `${styles.armorPill} ${styles.armorPillBlocked}`
                      : `${styles.armorPill} ${styles.armorPillWound}`
                  }
                >
                  {die.success ? (
                    <>
                      <Shield size={11} aria-hidden="true" />
                      BLOQUEADO
                    </>
                  ) : (
                    <>
                      <Flame size={11} aria-hidden="true" />1 FERIMENTO
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>

          {isFatal ? (
            <div
              role="alert"
              style={{
                marginTop: 10,
                padding: "7px 12px",
                borderRadius: 4,
                background: "rgba(127, 29, 29, 0.88)",
                border: "1px solid #f87171",
                color: "#fee2e2",
                fontSize: 12,
                fontWeight: 700,
                textAlign: "center",
                letterSpacing: "0.02em",
              }}
            >
              GOLPE FATAL: {survivorName} tem {currentHealth} PV e sofreu {wounds} ferimento
              {wounds > 1 ? "s" : ""}.
            </div>
          ) : null}

          <div className={styles.armorActionsRow}>
            {canRerollWithShield && onRerollShield ? (
              <OrnateButton
                variant="shield"
                size="sm"
                icon={<Shield size={14} />}
                onClick={onRerollShield}
              >
                Rerrolar com Escudo (1x)
              </OrnateButton>
            ) : null}
            {onAccept ? (
              <OrnateButton
                variant={isFatal ? "danger" : wounds > 0 ? "default" : "primary"}
                size="sm"
                onClick={onAccept}
              >
                {isFatal
                  ? "Confirmar queda"
                  : wounds > 0
                    ? `Aceitar (${wounds} ferimento${wounds > 1 ? "s" : ""})`
                    : "Sem ferimentos!"}
              </OrnateButton>
            ) : null}
          </div>
        </OrnateFrame>
      </div>
    </dialog>
  );
}
