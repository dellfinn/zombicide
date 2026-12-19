import { Flame, ScrollText, ShieldAlert, Skull, Trophy } from '../icons'
import {
  DANGER_META,
  OrnateButton,
  OrnateFrame,
  resolveDangerLevelFromXp,
} from '../ui'
import { formatMissionStatus } from './formatters'
import { getSurvivorCardAsset } from './survivorCardAssets'
import styles from './MissionStatusHud.module.css'
import type { MissionStatusHudProps, MissionStatusView } from './types'

export function MissionStatusHud({
  mission,
  sheets = [],
  selectedCharacterId,
  onSelectCharacter,
  onAcknowledgeOutcome,
  leadingControl,
  className,
}: MissionStatusHudProps) {
  const view = formatMissionStatus(mission)

  // Perigo da mesa no Black Plague = maior XP entre sobreviventes vivos
  const highestLivingXp = sheets.reduce((max, s) => {
    if (s.health <= 0) return max
    return Math.max(max, s.xp)
  }, 0)
  const tableDanger = resolveDangerLevelFromXp(highestLivingXp)
  const dangerMeta = DANGER_META[tableDanger]

  return (
    <section
      className={className ? `${styles.wrapper} ${className}` : styles.wrapper}
      aria-label="Iniciativa e perigo da mesa"
    >
      <div className={styles.row}>
        {leadingControl ? <div className={styles.leading}>{leadingControl}</div> : null}

        <OrnateFrame
          variant="bronze"
          padding="sm"
          className={styles.initiativeFrame}
          title={`${view.missionName} — ${view.objectiveTitle}: ${view.objectiveProgressText}`}
        >
          {sheets.length > 0 ? (
            <div className={styles.initiativeStrip} role="list" aria-label="Ordem de iniciativa">
              {sheets.map((sheet, idx) => {
                const asset = getSurvivorCardAsset(sheet.characterId, idx)
                const isDefeated = sheet.health <= 0
                const isSelected = sheet.characterId === selectedCharacterId
                const itemClass = [
                  styles.initTile,
                  sheet.isActiveTurn ? styles.initTileActive : '',
                  isSelected ? styles.initTileSelected : '',
                  isDefeated ? styles.initTileDead : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <button
                    key={sheet.characterId}
                    type="button"
                    role="listitem"
                    className={itemClass}
                    onClick={() => onSelectCharacter?.(sheet.characterId)}
                    title={`${sheet.name} (${sheet.actionsRemaining} PA)`}
                    aria-label={`${sheet.name}${sheet.isActiveTurn ? ' — Turno ativo' : ''}`}
                  >
                    {asset ? (
                      <img
                        src={asset.portraitUrl}
                        alt={sheet.name}
                        className={styles.initPortrait}
                        draggable={false}
                      />
                    ) : (
                      <span className={styles.initInitial}>
                        {sheet.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    {sheet.isActiveTurn ? (
                      <span className={styles.activePointer} aria-hidden="true" />
                    ) : null}
                  </button>
                )
              })}

              <div
                className={`${styles.initTile} ${styles.initTileZombie}`}
                role="listitem"
                title="Fase dos Zumbis (Ativação e Spawn)"
                aria-label="Turno dos Zumbis"
              >
                <Skull size={18} color="#f5a59b" aria-hidden="true" />
              </div>
            </div>
          ) : null}

          <div className={styles.tableDangerBar}>
            <span className={styles.dangerLabel}>PERIGO DA MESA:</span>
            <span
              className={styles.dangerValue}
              style={{ color: dangerMeta.colorHex }}
            >
              {dangerMeta.label.toUpperCase()}
            </span>
            <span className={styles.sep} aria-hidden="true">•</span>
            <span className={styles.roundText} aria-label={view.roundLabel}>
              RODADA {mission.round}
            </span>
            <span className={styles.sep} aria-hidden="true">•</span>
            <span className={styles.pressureTag} aria-label={`Nível de pressão: ${view.pressureLevel}`}>
              <ShieldAlert size={11} aria-hidden="true" />
              P{view.pressureLevel}
            </span>
          </div>
        </OrnateFrame>
      </div>

      {view.outcomeTitle ? (
        <div
          className={`${styles.outcomeBanner} ${
            view.status === 'victory' ? styles.victory : styles.defeat
          }`}
          role="status"
          aria-live="assertive"
        >
          <div className={styles.outcomeHeader}>
            {view.status === 'victory' ? (
              <Trophy size={26} color="#f5d484" aria-hidden="true" />
            ) : (
              <Skull size={26} color="#f28c7d" aria-hidden="true" />
            )}
            <div>
              <h3 className={styles.outcomeTitle}>{view.outcomeTitle}</h3>
              {view.outcomeDescription ? (
                <p className={styles.outcomeReason}>{view.outcomeDescription}</p>
              ) : null}
            </div>
          </div>

          {onAcknowledgeOutcome ? (
            <button
              type="button"
              className={styles.outcomeAction}
              onClick={onAcknowledgeOutcome}
            >
              Revisar resumo
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

export interface ObjectiveTrackerHudProps {
  readonly mission: MissionStatusView
  readonly isSheetOpen?: boolean
  readonly onToggleSheet?: () => void
}

export function ObjectiveTrackerHud({
  mission,
  isSheetOpen = false,
  onToggleSheet,
}: ObjectiveTrackerHudProps) {
  const view = formatMissionStatus(mission)

  return (
    <aside className={styles.objectiveWrap} aria-label="Objetivo da missão">
      <div className={styles.objectiveCard}>
        <div className={styles.objectiveHeader}>
          <span className={styles.objectiveBang} aria-hidden="true">!</span>
          <div className={styles.objectiveTitles}>
            <span className={styles.objectiveEyebrow}>OBJETIVO:</span>
            <strong className={styles.objectiveName}>{view.objectiveTitle}</strong>
          </div>
        </div>

        <div className={styles.objectiveRule} aria-hidden="true" />

        <div className={styles.objectiveChecklist}>
          <span className={styles.objectiveCheck} aria-hidden="true">
            {view.status === 'victory' ? '✓' : ''}
          </span>
          <span className={styles.objectiveText}>{view.objectiveProgressText}</span>
        </div>

        <div className={styles.objectiveMeta}>
          <span className={styles.beaconPill}>
            <Flame size={12} color="#f5b459" aria-hidden="true" />
            Faróis {view.beaconsCountText}
          </span>
          {onToggleSheet ? (
            <OrnateButton
              size="sm"
              variant="ghost"
              active={isSheetOpen}
              icon={<ScrollText size={12} />}
              onClick={onToggleSheet}
            >
              {isSheetOpen ? 'Ocultar Ficha' : 'Ficha'}
            </OrnateButton>
          ) : null}
        </div>
      </div>
    </aside>
  )
}
