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

interface FlamePalette {
  readonly outer: string;
  readonly mid: string;
  readonly core: string;
  readonly glow: string;
}

const FLAME_PALETTE: Readonly<Record<DangerLevel, FlamePalette>> = {
  blue: { outer: "#2563eb", mid: "#60a5fa", core: "#e0f2fe", glow: "#3b82f6" },
  yellow: { outer: "#b45309", mid: "#facc15", core: "#fef9c3", glow: "#eab308" },
  orange: { outer: "#c2410c", mid: "#fb923c", core: "#fef08a", glow: "#f97316" },
  red: { outer: "#991b1b", mid: "#ef4444", core: "#fecaca", glow: "#dc2626" },
};

function BronzeCornerFiligree({ className }: { readonly className: string }) {
  return (
    <svg className={`${styles.cornerFiligree} ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2 22V6C2 3.8 3.8 2 6 2H22"
        fill="none"
        stroke="#e2be76"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M5 17V7C5 5.9 5.9 5 7 5H17"
        fill="none"
        stroke="#8d652c"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="5.5" cy="5.5" r="2" fill="#f3d693" stroke="#3a240e" strokeWidth="0.9" />
    </svg>
  );
}

function DangerCrestShield({ level }: { readonly level: DangerLevel }) {
  const palette = FLAME_PALETTE[level];
  return (
    <svg
      className={styles.crestShieldWrap}
      viewBox="0 0 80 88"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`shieldBronze-${level}`} x1="8" y1="6" x2="72" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ecd08e" />
          <stop offset="35%" stopColor="#a87c3b" />
          <stop offset="72%" stopColor="#5b3d17" />
          <stop offset="100%" stopColor="#c89d53" />
        </linearGradient>
        <radialGradient id={`shieldBg-${level}`} cx="50%" cy="46%" r="54%">
          <stop offset="0%" stopColor={palette.glow} stopOpacity="0.48" />
          <stop offset="65%" stopColor="#261309" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#120906" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`flameOuter-${level}`} x1="40" y1="16" x2="40" y2="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={palette.core} />
          <stop offset="45%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.outer} />
        </linearGradient>
      </defs>

      {/* Outer sculpted kite shield */}
      <path
        d="M40 4 L71 14 C72 14.3 73 15.5 73 17 V45 C73 63 59 75 40 84 C21 75 7 63 7 45 V17 C7 15.5 8 14.3 9 14 Z"
        fill={`url(#shieldBronze-${level})`}
        stroke="#241509"
        strokeWidth="2.2"
      />
      {/* Inner recessed shield plate */}
      <path
        d="M40 9.5 L66.5 18 V44.5 C66.5 59.5 55 70 40 77.5 C25 70 13.5 59.5 13.5 44.5 V18 Z"
        fill={`url(#shieldBg-${level})`}
        stroke="#e6c47b"
        strokeOpacity="0.65"
        strokeWidth="1.4"
      />
      {/* Corner rivets on shield crown */}
      <circle cx="16" cy="20" r="2.2" fill="#f3d693" stroke="#3a230c" strokeWidth="0.9" />
      <circle cx="64" cy="20" r="2.2" fill="#f3d693" stroke="#3a230c" strokeWidth="0.9" />
      <circle cx="40" cy="11.5" r="2.2" fill="#f3d693" stroke="#3a230c" strokeWidth="0.9" />

      {/* Layered heraldic flame */}
      <path
        d="M41.5 17 C45 27 55 32 55 46 C55 57.5 48.2 66 40 66 C31.8 66 25 57.5 25 46.5 C25 38.5 29.5 32.5 33.5 29 C32.5 34 34.5 37 36.5 38 C35.2 29.5 38 22.5 41.5 17 Z"
        fill={`url(#flameOuter-${level})`}
      />
      <path
        d="M41 31 C43.5 38 49 42 49 50 C49 57.5 45 63.5 40 63.5 C35 63.5 31 57.5 31 50.5 C31 45 34.5 41.5 37 39.5 C36.5 43 38 45.5 39.5 46 C38.8 40.5 39.5 35 41 31 Z"
        fill={palette.core}
        fillOpacity="0.92"
      />
      {/* Subtle rising embers */}
      <circle cx="26" cy="28" r="1.5" fill={palette.core} fillOpacity="0.85" />
      <circle cx="55" cy="25" r="1.3" fill={palette.mid} fillOpacity="0.9" />
      <circle cx="51" cy="18" r="1" fill={palette.core} fillOpacity="0.75" />
    </svg>
  );
}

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
        <BronzeCornerFiligree className={styles.cornerTL} />
        <BronzeCornerFiligree className={styles.cornerTR} />
        <BronzeCornerFiligree className={styles.cornerBR} />
        <BronzeCornerFiligree className={styles.cornerBL} />

        <div className={styles.emblemOverhang}>
          <DangerCrestShield level={toLevel} />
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
