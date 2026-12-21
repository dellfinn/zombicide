import styles from "../CharacterSheetPanel.module.css";
import { XP_TICKS, getTickZoneClass } from "./sheetHelpers";

export interface SheetXpTrackProps {
  readonly xp: number;
  readonly clampedXp: number;
  readonly xpPercent: number;
  readonly dangerLabel: string;
}

export function SheetXpTrack({ xp, clampedXp, xpPercent, dangerLabel }: SheetXpTrackProps) {
  return (
    <div className={styles.xpTrackSection} aria-label={`Experiência: ${xp} XP (${dangerLabel})`}>
      <div className={styles.xpHeaderRow}>
        <span className={styles.bayCaption}>Trilha de Perigo</span>
        <span className={styles.xpBadge}>
          {xp} XP · {dangerLabel}
        </span>
      </div>
      <div className={styles.xpGroove}>
        <div
          className={styles.xpSliderArrow}
          style={{ left: `${xpPercent}%` }}
          title={`${xp} XP · Nível ${dangerLabel}`}
        />
      </div>
      <div className={styles.xpRuler}>
        {XP_TICKS.map((tick) => (
          <span
            key={tick}
            className={`${styles.xpTick} ${getTickZoneClass(tick)} ${
              tick === clampedXp ? styles.xpTickCurrent : ""
            }`}
          >
            {tick === 0 ||
            tick === 6 ||
            tick === 7 ||
            tick === 18 ||
            tick === 19 ||
            tick === 42 ||
            tick === 43 ||
            tick === clampedXp
              ? tick
              : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
