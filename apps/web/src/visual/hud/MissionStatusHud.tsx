import {
  Flame,
  Hourglass,
  ShieldAlert,
  Skull,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react'
import { formatMissionStatus } from './formatters'
import styles from './MissionStatusHud.module.css'
import type { MissionStatusHudProps } from './types'

export function MissionStatusHud({
  mission,
  onAcknowledgeOutcome,
  className,
}: MissionStatusHudProps) {
  const view = formatMissionStatus(mission)

  const phaseChipClass =
    view.phase === 'enemies'
      ? `${styles.chip} ${styles.phaseEnemies}`
      : view.phase === 'spawn'
        ? `${styles.chip} ${styles.phaseSpawn}`
        : `${styles.chip} ${styles.phaseChip}`

  return (
    <section
      className={className ? `${styles.wrapper} ${className}` : styles.wrapper}
      aria-label="Status da missão"
    >
      <div className={styles.bar}>
        <div className={styles.identity}>
          <h2 className={styles.missionTitle} title={view.missionName}>
            {view.missionName}
          </h2>
          <p className={styles.objectiveText}>
            <strong>{view.objectiveTitle}:</strong> {view.objectiveProgressText}
          </p>
        </div>

        <div className={styles.metrics}>
          <span className={styles.chip} aria-label={view.roundLabel}>
            <Hourglass size={14} className={styles.chipIcon} aria-hidden="true" />
            {view.roundLabel}
          </span>

          <span className={phaseChipClass} aria-label={`Fase atual: ${view.phaseLabel}`}>
            <Sparkles size={14} aria-hidden="true" />
            {view.phaseLabel}
          </span>

          <span className={styles.chip} aria-label={`Jogador ativo: ${view.activePlayerName}`}>
            <UserCheck size={14} className={styles.chipIcon} aria-hidden="true" />
            {view.activePlayerName}
          </span>

          <span className={styles.chip} aria-label={`Faróis ativos: ${view.beaconsCountText}`}>
            <Flame size={14} className={styles.chipIcon} aria-hidden="true" />
            {view.beaconsCountText} · {view.litZonesCount} luzes
          </span>

          <span
            className={`${styles.chip} ${styles.pressureChip}`}
            aria-label={`Nível de pressão: ${view.pressureLevel}`}
          >
            <ShieldAlert size={14} aria-hidden="true" />
            Pressão {view.pressureLevel}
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
