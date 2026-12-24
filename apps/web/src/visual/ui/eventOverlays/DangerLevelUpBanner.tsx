import bannerPlateDanger from "../assets/overlays/banner-plate-danger.webp";
import btnBannerContinue from "../assets/overlays/btn-banner-continue.webp";
import dangerCrestFlame from "../assets/overlays/danger-crest-flame.webp";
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

const PLATE_TIER_CLASS: Readonly<Record<DangerLevel, string>> = {
  blue: styles.bannerPlateBlue,
  yellow: styles.bannerPlateYellow,
  orange: styles.bannerPlateOrange,
  red: styles.bannerPlateRed,
};

const CREST_TIER_CLASS: Readonly<Record<DangerLevel, string>> = {
  blue: styles.crestBlue,
  yellow: styles.crestYellow,
  orange: styles.crestOrange,
  red: styles.crestRed,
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
      <div className={styles.bannerShell}>
        <img
          src={bannerPlateDanger}
          alt=""
          className={`${styles.bannerPlateImg} ${PLATE_TIER_CLASS[toLevel]}`}
          draggable={false}
          aria-hidden="true"
        />

        <div className={styles.emblemOverhang} aria-hidden="true">
          <img
            src={dangerCrestFlame}
            alt=""
            className={`${styles.crestShieldImg} ${CREST_TIER_CLASS[toLevel]}`}
            draggable={false}
          />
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
              <img
                src={btnBannerContinue}
                alt=""
                className={styles.continueBtnBg}
                draggable={false}
                aria-hidden="true"
              />
              <span className={styles.continueBtnLabel}>Continuar</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
