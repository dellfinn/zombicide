import styles from "../CharacterSheetPanel.module.css";
import type { DangerLevel } from "../types";

export const XP_TICKS = Array.from({ length: 44 }, (_, i) => i);
export const WOUND_HOLES = [0, 1, 2, 3] as const;

export function dangerRank(level: DangerLevel): number {
  switch (level) {
    case "blue":
      return 0;
    case "yellow":
      return 1;
    case "orange":
      return 2;
    case "red":
      return 3;
    default:
      return 0;
  }
}

export function getTickZoneClass(tick: number): string {
  if (tick <= 6) return styles.xpTickBlue;
  if (tick <= 18) return styles.xpTickYellow;
  if (tick <= 42) return styles.xpTickOrange;
  return styles.xpTickRed;
}
