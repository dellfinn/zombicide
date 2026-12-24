import { Flame } from "../../icons";
import { DANGER_META, type DangerLevel } from "../uiKitHelpers";
import styles from "./TransitionBanners.module.css";

export interface DangerLevelUpBannerProps {
  readonly characterName: string;
  readonly xp: number;
  readonly previousLevel: DangerLevel;
  readonly nextLevel: DangerLevel;
  readonly tableDangerChanged: boolean;
  readonly previousTableDanger: DangerLevel;
  readonly nextTableDanger: DangerLevel;
  readonly hasPendingSkillChoice?: boolean;
  readonly unlockedYellowAction?: boolean;
  readonly onContinue?: () => void;
}

const BANNER_TIER_CLASS: Readonly<Record<DangerLevel, string>> = {
  blue: styles.bannerDangerBlue,
  yellow: styles.bannerDangerYellow,
  orange: styles.bannerDangerOrange,
  red: styles.bannerDangerRed,
};

export function DangerLevelUpBanner({
  characterName,
  xp,
  previousLevel,
  nextLevel,
  tableDangerChanged,
  previousTableDanger,
  nextTableDanger,
  hasPendingSkillChoice = false,
  unlockedYellowAction = false,
  onContinue,
}: DangerLevelUpBannerProps) {
  const fromLevel = tableDangerChanged ? previousTableDanger : previousLevel;
  const toLevel = tableDangerChanged ? nextTableDanger : nextLevel;
  const fromMeta = DANGER_META[fromLevel];
  const toMeta = DANGER_META[toLevel];

  const detailParts: string[] = [];
  if (tableDangerChanged) {
    detailParts.push(`Acionado por ${characterName} (${xp} XP)`, "Spawns mais fortes");
  } else {
    detailParts.push(`${xp} XP`);
  }
  if (unlockedYellowAction) {
    detailParts.push("+1 Ação permanente por turno");
  }
  if (hasPendingSkillChoice) {
    detailParts.push("Nova habilidade disponível");
  }

  return (
    <div className={styles.stage} role="alert" aria-live="assertive">
      <div className={`${styles.bannerShell} ${BANNER_TIER_CLASS[toLevel]}`}>
        <div className={styles.crestShield} aria-hidden="true">
          <Flame size={28} color={toMeta.colorHex} />
        </div>

        <div className={styles.body}>
          <div className={styles.headline}>
            {tableDangerChanged ? (
              <>
                <span>PERIGO DA MESA SUBIU:</span>
                <span style={{ color: fromMeta.colorHex }}>{fromMeta.label.toUpperCase()}</span>
                <span className={styles.arrow} aria-hidden="true">
                  →
                </span>
                <span style={{ color: toMeta.colorHex }}>{toMeta.label.toUpperCase()}</span>
              </>
            ) : (
              <>
                <span>{characterName.toUpperCase()} ALCANÇOU O NÍVEL</span>
                <span style={{ color: toMeta.colorHex }}>{toMeta.label.toUpperCase()}</span>
              </>
            )}
          </div>
          <div className={styles.subtitle}>{detailParts.join(" · ")}</div>
        </div>

        {onContinue ? (
          <div className={styles.actions}>
            <button type="button" className={styles.continueBtn} onClick={onContinue}>
              Continuar
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
