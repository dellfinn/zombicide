import bannerPlateDeath from "../assets/overlays/banner-plate-death.webp";
import btnBannerContinue from "../assets/overlays/btn-banner-continue.webp";
import deathMedallionFrame from "../assets/overlays/death-medallion-frame.webp";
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
      <div className={styles.bannerShell}>
        <img
          src={bannerPlateDeath}
          alt=""
          className={styles.bannerPlateImg}
          draggable={false}
          aria-hidden="true"
        />

        <div className={styles.emblemOverhang} aria-hidden="true">
          <div className={styles.deathMedallionWrap}>
            <div className={styles.deathPortraitWindow}>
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
            <img
              src={deathMedallionFrame}
              alt=""
              className={styles.deathFrameImg}
              draggable={false}
            />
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
