import { Flame } from "../../icons";
import { OrnateButton } from "../OrnateButton";
import { DANGER_META, type DangerLevel } from "../uiKitHelpers";
import silhouetteAbominationArt from "../assets/overlays/silhouette-abomination.webp";
import silhouetteFattyArt from "../assets/overlays/silhouette-fatty.webp";
import silhouetteNecromancerArt from "../assets/overlays/silhouette-necromancer.webp";
import silhouetteRunnerArt from "../assets/overlays/silhouette-runner.webp";
import silhouetteWalkerArt from "../assets/overlays/silhouette-walker.webp";
import styles from "../uiKit.module.css";
import { OFFICIAL_BANDS_ORDER, formatCardStamp, inferSilhouetteFromText } from "./helpers";
import type { SpawnCardData, SpawnCardOverlayProps, SpawnCardSilhouetteKind } from "./types";

const SPAWN_BAND_COLOR_CLASS: Readonly<Record<DangerLevel, string>> = {
  red: styles.spawnBandRed,
  orange: styles.spawnBandOrange,
  yellow: styles.spawnBandYellow,
  blue: styles.spawnBandBlue,
};

const SILHOUETTE_ASSETS: Readonly<Record<SpawnCardSilhouetteKind, string>> = {
  walker: silhouetteWalkerArt,
  runner: silhouetteRunnerArt,
  fatty: silhouetteFattyArt,
  abomination: silhouetteAbominationArt,
  necromancer: silhouetteNecromancerArt,
};

function SpawnCardFace({
  card,
  activeLevel,
  zoneLabel,
  compact = false,
  className = "",
  animationDelayMs = 0,
}: {
  readonly card: SpawnCardData;
  readonly activeLevel: DangerLevel;
  readonly zoneLabel: string;
  readonly compact?: boolean;
  readonly className?: string;
  readonly animationDelayMs?: number;
}) {
  const stamp = formatCardStamp(card.cardCode);
  const heading = (card.title ?? "INVASÃO DE ZUMBIS").toUpperCase();

  return (
    <div
      className={`${styles.zombicideCard} ${compact ? styles.zombicideCardCompact : ""} ${styles.cardFlipIn} ${className}`}
      style={{ animationDelay: `${animationDelayMs}ms` }}
    >
      <span className={styles.zombicideCardScratches} aria-hidden="true" />
      <span className={styles.zombicideCardStamp} aria-hidden="true">
        {stamp}
      </span>

      <div className={styles.zombicideCardHeader}>
        <div className={styles.zombicideCardTitle}>{heading}</div>
        <div className={styles.zombicideCardZone}>{zoneLabel}</div>
      </div>

      <div className={styles.zombicideBands}>
        {OFFICIAL_BANDS_ORDER.map((level) => {
          const isActive = level === activeLevel;
          const rowText = card.rows[level];
          const silhouette =
            card.rowEnemies !== undefined
              ? card.rowEnemies[level]
              : inferSilhouetteFromText(rowText);
          const dangerLabel = DANGER_META[level].label;

          return (
            <div
              key={level}
              aria-label={`${dangerLabel}: ${rowText}`}
              className={`${styles.zombicideBand} ${
                isActive ? styles.zombicideBandActive : styles.zombicideBandInactive
              }`}
            >
              <div className={styles.zombicideBandTextPane}>
                <span className={styles.zombicideBandValue}>{rowText}</span>
              </div>
              <div className={`${styles.zombicideBandArtPane} ${SPAWN_BAND_COLOR_CLASS[level]}`}>
                {silhouette ? (
                  <img
                    src={SILHOUETTE_ASSETS[silhouette]}
                    alt=""
                    aria-hidden="true"
                    className={styles.zombicideSilhouette}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SpawnCardOverlay({
  activeLevel,
  zoneLabel,
  cards,
  multiplier = 1,
  doubleSpawnStage = "combined",
  onContinue,
}: SpawnCardOverlayProps) {
  const isDouble = multiplier > 1;
  const keyedCards = cards.map((card, pos) => ({
    card,
    slotId: `${card.cardCode}-${pos}`,
    isEven: pos % 2 === 0,
    delayMs: pos * 110,
    combinedDelayMs: (pos + 1) * 110,
  }));

  if (isDouble && doubleSpawnStage === "origin") {
    return (
      <output className={styles.overlayStage} aria-live="polite">
        <div
          className={`${styles.zombicideCard} ${styles.cardFlipIn} ${styles.doubleSpawnOriginCard}`}
        >
          <span className={styles.zombicideCardScratches} aria-hidden="true" />
          <span className={styles.zombicideCardStamp} aria-hidden="true">
            ×{multiplier}
          </span>
          <div className={styles.doubleSpawnHeader}>
            <div className={styles.doubleSpawnTitle}>ENTRADA EM DOBRO!</div>
            <div className={styles.zombicideCardZone}>{zoneLabel}</div>
          </div>
          <div className={styles.doubleSpawnSealWrap}>
            <span className={styles.multiplierSeal}>×{multiplier}</span>
          </div>
          <div className={styles.doubleSpawnFoot}>
            NENHUM ZUMBI AQUI · PRÓXIMO SPAWN ×{multiplier}
          </div>
        </div>

        {onContinue ? (
          <OrnateButton variant="primary" size="sm" onClick={onContinue}>
            Próximo Spawn
          </OrnateButton>
        ) : null}
      </output>
    );
  }

  if (isDouble && doubleSpawnStage === "target") {
    return (
      <output className={styles.overlayStage} aria-live="polite">
        <div className={styles.doubleSpawnTargets}>
          <div className={`${styles.fanCards} ${cards.length > 2 ? styles.fanCardsWide : ""}`}>
            {keyedCards.map((entry) => (
              <SpawnCardFace
                key={entry.slotId}
                card={entry.card}
                activeLevel={activeLevel}
                zoneLabel={zoneLabel}
                compact
                className={entry.isEven ? styles.fanLeft : styles.fanRight}
                animationDelayMs={entry.delayMs}
              />
            ))}
          </div>
          <span className={styles.doubleSpawnOverlaySeal} aria-hidden="true">
            ×{multiplier}
          </span>
        </div>

        {onContinue ? (
          <OrnateButton variant="primary" size="sm" onClick={onContinue}>
            Resolver Spawn
          </OrnateButton>
        ) : null}
      </output>
    );
  }

  if (isDouble) {
    return (
      <output className={styles.overlayStage} aria-live="polite">
        <div className={styles.doubleSpawnArena}>
          <div
            className={`${styles.zombicideCard} ${styles.cardFlipIn} ${styles.doubleSpawnOriginCard}`}
          >
            <span className={styles.zombicideCardScratches} aria-hidden="true" />
            <span className={styles.zombicideCardStamp} aria-hidden="true">
              ×{multiplier}
            </span>
            <div className={styles.doubleSpawnHeader}>
              <div className={styles.doubleSpawnTitle}>ENTRADA EM DOBRO!</div>
              <div className={styles.zombicideCardZone}>DOUBLE SPAWN</div>
            </div>
            <div className={styles.doubleSpawnSealWrap}>
              <span className={styles.multiplierSeal}>×{multiplier}</span>
            </div>
            <div className={styles.doubleSpawnFoot}>NENHUM ZUMBI AQUI</div>
          </div>

          <div className={styles.doubleSpawnArc} aria-hidden="true">
            <Flame size={20} color="#fde047" />
          </div>

          <div className={styles.doubleSpawnTargets}>
            <div className={`${styles.fanCards} ${cards.length > 2 ? styles.fanCardsWide : ""}`}>
              {keyedCards.map((entry) => (
                <SpawnCardFace
                  key={entry.slotId}
                  card={entry.card}
                  activeLevel={activeLevel}
                  zoneLabel={zoneLabel}
                  compact
                  className={entry.isEven ? styles.fanLeft : styles.fanRight}
                  animationDelayMs={entry.combinedDelayMs}
                />
              ))}
            </div>
            <span className={styles.doubleSpawnOverlaySeal} aria-hidden="true">
              ×{multiplier}
            </span>
          </div>
        </div>

        {onContinue ? (
          <OrnateButton variant="primary" size="sm" onClick={onContinue}>
            Resolver Spawn
          </OrnateButton>
        ) : null}
      </output>
    );
  }

  return (
    <output className={styles.overlayStage} aria-live="polite">
      <div className={styles.spawnCardsRow}>
        {keyedCards.map((entry) => (
          <SpawnCardFace
            key={entry.slotId}
            card={entry.card}
            activeLevel={activeLevel}
            zoneLabel={zoneLabel}
            animationDelayMs={entry.delayMs}
          />
        ))}
      </div>

      {onContinue ? (
        <OrnateButton variant="primary" size="sm" onClick={onContinue}>
          Resolver Spawn
        </OrnateButton>
      ) : null}
    </output>
  );
}
