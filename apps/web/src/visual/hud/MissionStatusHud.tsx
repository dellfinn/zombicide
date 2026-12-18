import { Flame, ShieldAlert, Skull, Trophy } from '../icons'
import { formatMissionStatus } from './formatters'
import styles from './MissionStatusHud.module.css'
import type { MissionStatusHudProps } from './types'

export function MissionStatusHud({
  mission,
  onAcknowledgeOutcome,
  leadingControl,
  className,
}: MissionStatusHudProps) {
  const view = formatMissionStatus(mission)

  return (
    <section
      className={className ? `${styles.wrapper} ${className}` : styles.wrapper}
      aria-label="Status da missão"
    >
      <div className={styles.row}>
        {leadingControl ? <div className={styles.leading}>{leadingControl}</div> : null}

        <div
          className={styles.pill}
          title={`${view.missionName} — ${view.objectiveTitle}: ${view.objectiveProgressText}`}
        >
          <span className={styles.roundTag} aria-label={view.roundLabel}>
            R{mission.round}
          </span>
          <span className={styles.divider} aria-hidden="true">|</span>
          <span className={styles.objectiveItem} aria-label={`Faróis ativos: ${view.beaconsCountText}`}>
            <Flame size={13} className={styles.flameIcon} aria-hidden="true" />
            <span>{view.beaconsCountText}</span>
          </span>
          <span className={styles.divider} aria-hidden="true">|</span>
          <span className={styles.pressureItem} aria-label={`Nível de pressão: ${view.pressureLevel}`}>
            <ShieldAlert size={13} className={styles.pressureIcon} aria-hidden="true" />
            <span>Pressão {view.pressureLevel}</span>
          </span>
        </div>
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
