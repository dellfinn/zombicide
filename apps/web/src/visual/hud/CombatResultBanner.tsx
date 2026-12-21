import { Shield, Skull, Sparkles, Swords, Target, X } from "../icons";
import { OrnateFrame } from "../ui";
import { formatCombatResult } from "./formatters";
import styles from "./CombatResultBanner.module.css";
import type { CombatResultBannerProps } from "./types";

const PIP_POSITIONS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[50, 50]],
  2: [
    [34, 34],
    [66, 66],
  ],
  3: [
    [34, 34],
    [50, 50],
    [66, 66],
  ],
  4: [
    [34, 34],
    [66, 34],
    [34, 66],
    [66, 66],
  ],
  5: [
    [34, 34],
    [66, 34],
    [50, 50],
    [34, 66],
    [66, 66],
  ],
  6: [
    [34, 30],
    [66, 30],
    [34, 50],
    [66, 50],
    [34, 70],
    [66, 70],
  ],
};

function CombatDie3D({
  value,
  isHit,
  idSuffix,
}: {
  readonly value: number;
  readonly isHit: boolean;
  readonly idSuffix: string;
}) {
  const clamped = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIP_POSITIONS[clamped] ?? PIP_POSITIONS[1];
  const uid = `crb-die-${idSuffix}`;

  return (
    <svg width={62} height={62} viewBox="0 0 88 88" className={styles.dieSvg} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHit ? "#fff9db" : "#73685c"} />
          <stop offset="55%" stopColor={isHit ? "#f3d082" : "#524940"} />
          <stop offset="100%" stopColor={isHit ? "#c99234" : "#3a332c"} />
        </linearGradient>
        <linearGradient id={`${uid}-left`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHit ? "#e4b85e" : "#4a423a"} />
          <stop offset="100%" stopColor={isHit ? "#9c6a1f" : "#26211c"} />
        </linearGradient>
        <linearGradient id={`${uid}-right`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isHit ? "#b98229" : "#36302a"} />
          <stop offset="100%" stopColor={isHit ? "#6a430f" : "#191512"} />
        </linearGradient>
      </defs>
      <ellipse cx="44" cy="79" rx="28" ry="6" fill="rgba(0,0,0,0.68)" />
      <path
        d="M44 8 L76 23 L44 38 L12 23 Z"
        fill={`url(#${uid}-top)`}
        stroke={isHit ? "#fff5cc" : "#85786a"}
        strokeOpacity={isHit ? "0.88" : "0.45"}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 23 L44 38 L44 74 L12 58 Z"
        fill={`url(#${uid}-left)`}
        stroke={isHit ? "#f5d080" : "#5e544a"}
        strokeOpacity={isHit ? "0.65" : "0.4"}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M76 23 L44 38 L44 74 L76 58 Z"
        fill={`url(#${uid}-right)`}
        stroke={isHit ? "#d49d3b" : "#473f37"}
        strokeOpacity={isHit ? "0.6" : "0.4"}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {pips.map(([px, py]) => {
        const nx = (px - 50) / 36;
        const ny = (py - 50) / 36;
        const isoX = 44 + (nx - ny) * 14;
        const isoY = 23 + (nx + ny) * 7;
        return (
          <ellipse
            key={`${px}-${py}`}
            cx={isoX}
            cy={isoY}
            rx={3.2}
            ry={1.9}
            fill={isHit ? "#4b2d07" : "#171411"}
            stroke={isHit ? "#fff1bd" : "#6c6054"}
            strokeWidth="0.45"
            strokeOpacity="0.55"
          />
        );
      })}
      <circle cx="23" cy="43" r="2.5" fill={isHit ? "#3f2405" : "#14110f"} opacity="0.8" />
      <circle cx="33" cy="56" r="2.5" fill={isHit ? "#3f2405" : "#14110f"} opacity="0.8" />
      <circle cx="56" cy="48" r="2.4" fill={isHit ? "#381f04" : "#110f0d"} opacity="0.76" />
      <circle cx="65" cy="43" r="2.4" fill={isHit ? "#381f04" : "#110f0d"} opacity="0.76" />
      <circle cx="60" cy="59" r="2.4" fill={isHit ? "#381f04" : "#110f0d"} opacity="0.76" />
      <g transform="translate(64, 64)">
        <circle
          cx="0"
          cy="0"
          r="11"
          fill={isHit ? "#231606" : "#161310"}
          stroke={isHit ? "#fde68a" : "#786c5e"}
          strokeWidth="1.4"
        />
        <text
          x="0"
          y="4.2"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="800"
          fontSize="12"
          fill={isHit ? "#fff3c4" : "#b8ab9a"}
        >
          {value}
        </text>
      </g>
    </svg>
  );
}

export function CombatResultBanner({ result, onDismiss, className }: CombatResultBannerProps) {
  if (!result) return null;

  const view = formatCombatResult(result);

  return (
    <output
      className={
        className !== undefined && className.length > 0
          ? `${styles.bannerShell} ${className}`
          : styles.bannerShell
      }
      aria-live="polite"
      aria-label="Resultado do combate"
    >
      <OrnateFrame
        variant={view.isHitSuccess ? "bronze" : "crimson"}
        padding="md"
        glow={view.isHitSuccess}
        className={styles.banner}
      >
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <Swords size={15} color="#f5d996" aria-hidden="true" />
            <h3 className={styles.headline}>{view.headline}</h3>
          </div>

          {onDismiss ? (
            <button
              type="button"
              className={styles.dismissButton}
              onClick={onDismiss}
              aria-label="Fechar resultado de combate"
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className={styles.diceRow} aria-label="Dados rolados">
          {view.dice.map((die) => (
            <div key={`${view.attackId}-die-${die.index}`} className={styles.dieWrap}>
              <span className={die.isHit ? styles.pillHit : styles.pillMiss}>
                {die.isHit ? "ACERTO" : "ERRO"}
              </span>
              <span
                className={die.isHit ? styles.dieHit : styles.dieMiss}
                title={
                  die.effective !== die.raw
                    ? `Dado ${die.raw} (efetivo ${die.effective})`
                    : `Dado ${die.raw}`
                }
                aria-label={`Dado ${die.index + 1}: ${die.effective} (${die.isHit ? "acerto" : "erro"})`}
              >
                <CombatDie3D
                  value={die.effective}
                  isHit={die.isHit}
                  idSuffix={`${view.attackId}-${die.index}`}
                />
              </span>
            </div>
          ))}
        </div>
      </OrnateFrame>

      {/* Fita inferior escura com resumo de combate (ARMA · ACERTOS · +XP) */}
      <div className={styles.summaryRibbon}>
        <span className={styles.ribbonPrimary}>
          {result.weaponName.toUpperCase()} ({view.thresholdLabel})
        </span>
        <span className={styles.ribbonDot}>·</span>
        <span className={styles.statBadge}>
          <Target size={11} color="#fde68a" aria-hidden="true" />
          {view.hitsLabel}
        </span>

        <span
          className={
            view.armorBlocked ? `${styles.statBadge} ${styles.armorBadge}` : styles.statBadge
          }
        >
          <Shield size={11} aria-hidden="true" />
          {view.damageLabel}
        </span>

        {view.eliminatedLabel !== null && view.eliminatedLabel !== "" ? (
          <span className={`${styles.statBadge} ${styles.eliminatedBadge}`}>
            <Skull size={11} aria-hidden="true" />
            {view.eliminatedLabel}
          </span>
        ) : null}

        <span className={`${styles.statBadge} ${styles.xpBadge}`}>
          <Sparkles size={11} aria-hidden="true" />
          {view.xpLabel}
        </span>
      </div>
    </output>
  );
}
