import { Flame, ScrollText, Skull, Trophy } from "../icons";
import { DANGER_META, resolveDangerLevelFromXp } from "../ui";
import activeChevronUrl from "../ui/assets/top/active-turn-chevron.svg";
import lowerFiligreeUrl from "../ui/assets/top/initiative-lower-filigree.svg";
import sideWingUrl from "../ui/assets/top/initiative-side-wing.svg";
import topCrestUrl from "../ui/assets/top/initiative-top-crest.svg";
import zombieSkullPortrait from "../ui/assets/top/zombie-skull-portrait.webp";
import { formatMissionStatus } from "./formatters";
import { getSurvivorCardAsset } from "./survivorCardAssets";
import styles from "./MissionStatusHud.module.css";
import type { CharacterSheetViewModel, MissionStatusHudProps, MissionStatusView } from "./types";

const EMPTY_SHEETS: readonly CharacterSheetViewModel[] = [];

export function MissionStatusHud({
  mission,
  sheets = EMPTY_SHEETS,
  selectedCharacterId,
  onSelectCharacter,
  onAcknowledgeOutcome,
  leadingControl,
  className,
}: MissionStatusHudProps) {
  const view = formatMissionStatus(mission);

  // Perigo da mesa no Black Plague = maior XP entre sobreviventes vivos
  const highestLivingXp = sheets.reduce((max, s) => {
    if (s.health <= 0) return max;
    return Math.max(max, s.xp);
  }, 0);
  const tableDanger = resolveDangerLevelFromXp(highestLivingXp);
  const dangerMeta = DANGER_META[tableDanger];

  return (
    <section
      className={
        className !== undefined && className !== ""
          ? `${styles.wrapper} ${className}`
          : styles.wrapper
      }
      aria-label="Iniciativa e perigo da mesa"
    >
      <div className={styles.row}>
        {leadingControl !== undefined && leadingControl !== null ? (
          <div className={styles.leading}>{leadingControl}</div>
        ) : null}

        <div
          className={styles.heraldicDock}
          title={`${view.missionName} — ${view.objectiveTitle}: ${view.objectiveProgressText}`}
        >
          <div className={styles.heraldicUpper}>
            <img
              src={topCrestUrl}
              alt=""
              aria-hidden="true"
              className={styles.topCrest}
              draggable={false}
            />
            <img
              src={sideWingUrl}
              alt=""
              aria-hidden="true"
              className={`${styles.sideWing} ${styles.sideWingLeft}`}
              draggable={false}
            />
            <img
              src={sideWingUrl}
              alt=""
              aria-hidden="true"
              className={`${styles.sideWing} ${styles.sideWingRight}`}
              draggable={false}
            />

            {sheets.length > 0 ? (
              <ul
                className={styles.initiativeStrip}
                aria-label="Ordem de iniciativa"
                style={{ listStyle: "none", margin: 0, padding: 0 }}
              >
                {sheets.map((sheet, idx) => {
                  const asset = getSurvivorCardAsset(sheet.characterId, idx);
                  const isDefeated = sheet.health <= 0;
                  const isSelected = sheet.characterId === selectedCharacterId;
                  const safeMaxHealth = Math.max(1, sheet.maxHealth);
                  const healthPct = Math.max(
                    0,
                    Math.min(100, Math.round((sheet.health / safeMaxHealth) * 100)),
                  );
                  const itemClass = [
                    styles.initTile,
                    sheet.isActiveTurn ? styles.initTileActive : "",
                    isSelected ? styles.initTileSelected : "",
                    isDefeated ? styles.initTileDead : "",
                  ]
                    .filter(Boolean)
                    .join(" ");

                  return (
                    <li key={sheet.characterId} style={{ display: "contents" }}>
                      <button
                        type="button"
                        className={itemClass}
                        onClick={() => {
                          onSelectCharacter?.(sheet.characterId);
                        }}
                        title={`${sheet.name} (${sheet.health}/${sheet.maxHealth} PV · ${sheet.actionsRemaining} PA)`}
                        aria-label={`${sheet.name}${sheet.isActiveTurn ? " — Turno ativo" : ""}`}
                      >
                        <span className={styles.initPortraitClip}>
                          {asset ? (
                            <img
                              src={asset.portraitUrl}
                              alt={sheet.name}
                              className={styles.initPortrait}
                              data-character={sheet.characterId.toLowerCase()}
                              draggable={false}
                            />
                          ) : (
                            <span className={styles.initInitial}>
                              {sheet.name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span className={styles.initPortraitVignette} aria-hidden="true" />
                          <span className={styles.initHealthTrack} aria-hidden="true">
                            <span
                              className={styles.initHealthFill}
                              style={{ width: `${healthPct}%` }}
                            />
                          </span>
                        </span>

                        {isDefeated ? (
                          <span className={styles.initDeadSkullPin} aria-hidden="true">
                            <Skull size={11} />
                          </span>
                        ) : null}

                        {sheet.isActiveTurn ? (
                          <img
                            src={activeChevronUrl}
                            alt=""
                            aria-hidden="true"
                            className={styles.activeChevron}
                            draggable={false}
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}

                <li
                  className={`${styles.initTile} ${styles.initTileZombie}`}
                  title="Fase dos Zumbis (Ativação e Spawn)"
                  aria-label="Turno dos Zumbis"
                >
                  <span className={styles.initPortraitClip}>
                    <img
                      src={zombieSkullPortrait}
                      alt=""
                      aria-hidden="true"
                      className={styles.initZombiePortrait}
                      draggable={false}
                    />
                    <span className={styles.initHealthTrack} aria-hidden="true">
                      <span className={styles.initHealthFill} style={{ width: "100%" }} />
                    </span>
                  </span>
                </li>
              </ul>
            ) : null}
          </div>

          <div className={styles.heraldicLowerWrap}>
            <img
              src={lowerFiligreeUrl}
              alt=""
              aria-hidden="true"
              className={`${styles.lowerFiligree} ${styles.lowerFiligreeLeft}`}
              draggable={false}
            />
            <img
              src={lowerFiligreeUrl}
              alt=""
              aria-hidden="true"
              className={`${styles.lowerFiligree} ${styles.lowerFiligreeRight}`}
              draggable={false}
            />
            <div
              key={tableDanger}
              className={`${styles.tableDangerRibbonBorder} ${styles.tableDangerPulse}`}
            >
              <div
                className={styles.tableDangerRibbonInner}
                aria-label={`Perigo da mesa: ${dangerMeta.label}, ${view.roundLabel}, nível de pressão ${view.pressureLevel}`}
              >
                <span className={styles.dangerLabel}>PERIGO DA MESA:</span>
                <span className={styles.dangerValue} style={{ color: dangerMeta.colorHex }}>
                  {dangerMeta.label.toUpperCase()}
                </span>
                <span className={styles.sep} aria-hidden="true">
                  •
                </span>
                <span className={styles.roundText}>RODADA {mission.round}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {view.outcomeTitle !== null && view.outcomeTitle.length > 0 ? (
        <output
          className={`${styles.outcomeBanner} ${
            view.status === "victory" ? styles.victory : styles.defeat
          }`}
          aria-live="assertive"
        >
          <div className={styles.outcomeHeader}>
            {view.status === "victory" ? (
              <Trophy size={26} color="#f5d484" aria-hidden="true" />
            ) : (
              <Skull size={26} color="#f28c7d" aria-hidden="true" />
            )}
            <div>
              <h3 className={styles.outcomeTitle}>{view.outcomeTitle}</h3>
              {view.outcomeDescription !== null && view.outcomeDescription.length > 0 ? (
                <p className={styles.outcomeReason}>{view.outcomeDescription}</p>
              ) : null}
            </div>
          </div>

          {onAcknowledgeOutcome ? (
            <button type="button" className={styles.outcomeAction} onClick={onAcknowledgeOutcome}>
              Revisar resumo
            </button>
          ) : null}
        </output>
      ) : null}
    </section>
  );
}

export interface ObjectiveTrackerHudProps {
  readonly mission: MissionStatusView;
  readonly isSheetOpen?: boolean;
  readonly onToggleSheet?: () => void;
}

export function ObjectiveTrackerHud({
  mission,
  isSheetOpen = false,
  onToggleSheet,
}: ObjectiveTrackerHudProps) {
  const view = formatMissionStatus(mission);

  return (
    <aside className={styles.objectiveWrap} aria-label="Objetivo da missão">
      <div className={styles.objectiveBand}>
        <div className={styles.objectiveHeader}>
          <span className={styles.objectiveBang} aria-hidden="true">
            !
          </span>
          <div className={styles.objectiveTitles}>
            <span className={styles.objectiveEyebrow}>OBJETIVO:</span>
            <strong className={styles.objectiveName}>{view.objectiveTitle}</strong>
          </div>
        </div>

        <div className={styles.objectiveChecklist}>
          <span
            className={`${styles.objectiveCheck} ${
              view.status === "victory" ? styles.objectiveCheckDone : ""
            }`}
            aria-hidden="true"
          >
            {view.status === "victory" ? "✓" : ""}
          </span>
          <span className={styles.objectiveText}>{view.objectiveProgressText}</span>
        </div>
      </div>

      <div className={styles.objectiveFooter}>
        <span className={styles.beaconPill}>
          <Flame size={11} color="#e8b255" aria-hidden="true" />
          {view.counterLabel ?? "Faróis"} {view.beaconsCountText}
        </span>
        {onToggleSheet ? (
          <button
            type="button"
            className={`${styles.sheetToggleBtn} ${isSheetOpen ? styles.sheetToggleBtnActive : ""}`}
            onClick={onToggleSheet}
            aria-pressed={isSheetOpen}
          >
            <ScrollText size={11} aria-hidden="true" />
            <span>{isSheetOpen ? "Ocultar Ficha" : "Ficha"}</span>
          </button>
        ) : null}
      </div>
    </aside>
  );
}
