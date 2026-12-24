import { Skull } from "../../icons";
import { DANGER_META, type DangerLevel } from "../uiKitHelpers";
import styles from "./TransitionBanners.module.css";

export interface SurvivorDeathBannerProps {
  readonly survivorName: string;
  readonly portraitUrl?: string;
  readonly zoneId?: string;
  readonly causeLabel?: string;
  readonly remainingSurvivors: number;
  readonly previousTableDanger?: DangerLevel;
  readonly nextTableDanger?: DangerLevel;
  readonly onContinue?: () => void;
}

function BronzeCornerFiligree({ className }: { readonly className: string }) {
  return (
    <svg className={`${styles.cornerFiligree} ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2 22V6C2 3.8 3.8 2 6 2H22"
        fill="none"
        stroke="#dfb97a"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M5 17V7C5 5.9 5.9 5 7 5H17"
        fill="none"
        stroke="#845435"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="5.5" cy="5.5" r="2" fill="#f0cfa0" stroke="#3a1912" strokeWidth="0.9" />
    </svg>
  );
}

export function SurvivorDeathBanner({
  survivorName,
  portraitUrl,
  zoneId,
  causeLabel = "Ataque Zumbi",
  remainingSurvivors,
  previousTableDanger,
  nextTableDanger,
  onContinue,
}: SurvivorDeathBannerProps) {
  const dangerRecalculated =
    previousTableDanger !== undefined &&
    nextTableDanger !== undefined &&
    previousTableDanger !== nextTableDanger;
  const remainingLabel =
    remainingSurvivors === 0
      ? "Nenhum sobrevivente restante"
      : remainingSurvivors === 1
        ? "1 sobrevivente restante"
        : `${remainingSurvivors} sobreviventes restantes`;

  const lineParts: string[] = [];
  if (zoneId !== undefined && zoneId !== "") {
    lineParts.push(`Zona ${zoneId}`, causeLabel, remainingLabel);
  } else {
    lineParts.push(causeLabel, remainingLabel);
  }

  return (
    <div className={styles.stage} role="alert" aria-live="assertive">
      <div className={`${styles.bannerShell} ${styles.bannerDeath}`}>
        <BronzeCornerFiligree className={styles.cornerTL} />
        <BronzeCornerFiligree className={styles.cornerTR} />
        <BronzeCornerFiligree className={styles.cornerBR} />
        <BronzeCornerFiligree className={styles.cornerBL} />

        <div className={styles.emblemOverhang}>
          <div className={styles.deathMedallionWrap}>
            <div className={styles.deathPortraitRing}>
              <div className={styles.deathPortraitCircle}>
                {portraitUrl !== undefined && portraitUrl !== "" ? (
                  <img
                    src={portraitUrl}
                    alt=""
                    className={styles.deathPortraitImg}
                    draggable={false}
                  />
                ) : (
                  <span className={styles.deathPortraitInitial}>
                    {survivorName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
            </div>
            <span className={styles.deathSkullPin}>
              <Skull size={15} />
            </span>
          </div>
        </div>

        <div className={styles.body}>
          <div className={styles.headline}>{survivorName.toUpperCase()} CAIU EM COMBATE</div>
          <div className={styles.subtitle}>
            <div>{lineParts.join(" · ")}</div>
            {dangerRecalculated ? (
              <div>
                Perigo da mesa:{" "}
                <span
                  className={styles.subHighlight}
                  style={{ color: DANGER_META[previousTableDanger].colorHex }}
                >
                  {DANGER_META[previousTableDanger].label}
                </span>
                {" → "}
                <span
                  className={styles.subHighlight}
                  style={{ color: DANGER_META[nextTableDanger].colorHex }}
                >
                  {DANGER_META[nextTableDanger].label}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {onContinue ? (
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.continueBtn} ${styles.continueBtnDeath}`}
              onClick={onContinue}
            >
              Continuar
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
