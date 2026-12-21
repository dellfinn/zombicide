import { Skull } from "../../icons";
import styles from "../CharacterSheetPanel.module.css";
import { WOUND_HOLES } from "./sheetHelpers";

export interface SheetTopPegStripProps {
  readonly woundsTaken: number;
  readonly maxHealth: number;
  readonly healthText: string;
  readonly actionsRemaining: number;
  readonly maxActionPegs: number;
  readonly zoneId: string;
  readonly isActiveTurn: boolean;
}

export function SheetTopPegStrip({
  woundsTaken,
  maxHealth,
  healthText,
  actionsRemaining,
  maxActionPegs,
  zoneId,
  isActiveTurn,
}: SheetTopPegStripProps) {
  return (
    <div className={styles.topPegStrip}>
      <div className={styles.woundsBlock} aria-label={`Ferimentos: ${woundsTaken} de ${maxHealth}`}>
        <span className={styles.skullMedallion} title={`Vida: ${healthText}`}>
          <Skull size={12} aria-hidden="true" />
        </span>
        <div className={styles.woundHoles}>
          {WOUND_HOLES.map((hole) => {
            const hasPeg = hole === woundsTaken;
            return (
              <div key={hole} className={styles.woundSlot}>
                <span
                  className={hasPeg ? `${styles.pegHole} ${styles.pegPyramid}` : styles.pegHole}
                  title={
                    hole === 0
                      ? "0 ferimentos (Ileso)"
                      : hole === 3
                        ? "3 ferimentos (Derrotado)"
                        : `${hole} ferimento(s)`
                  }
                />
                <span className={styles.woundNum}>{hole}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.actionsBlock} aria-label={`Ações restantes: ${actionsRemaining}`}>
        <span className={styles.stripLabel}>PA</span>
        <div className={styles.actionPegs}>
          {Array.from({ length: maxActionPegs }, (_, idx) => {
            const active = idx < actionsRemaining;
            return (
              <span
                key={idx}
                className={active ? `${styles.pegHole} ${styles.pegPyramid}` : styles.pegHole}
              />
            );
          })}
        </div>
      </div>

      <div className={styles.zonePlate}>
        <span className={styles.zoneTag}>{zoneId}</span>
        <span className={styles.turnTag}>{isActiveTurn ? "Ativo" : "Espera"}</span>
      </div>
    </div>
  );
}
