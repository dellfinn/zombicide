import { RotateCcw, Settings, Skull, Trophy } from 'lucide-react'
import type { SoloStats } from '../../../../../packages/engine/singleplayer'
import styles from './SoloOutcomeModal.module.css'

export interface SoloOutcomeModalProps {
  readonly status: 'victory' | 'defeat'
  readonly missionName: string
  readonly reason?: string
  readonly round: number
  readonly stats: SoloStats
  readonly onRestart: () => void
  readonly onBackToSetup: () => void
}

export function SoloOutcomeModal({
  status,
  missionName,
  reason,
  round,
  stats,
  onRestart,
  onBackToSetup,
}: SoloOutcomeModalProps) {
  const isVictory = status === 'victory'

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Resultado da partida solo">
      <div className={`${styles.modal} ${isVictory ? styles.victory : styles.defeat}`}>
        <div className={styles.header}>
          {isVictory ? (
            <Trophy size={34} color="#f5d484" aria-hidden="true" />
          ) : (
            <Skull size={34} color="#f28c7d" aria-hidden="true" />
          )}
          <div>
            <h2 className={styles.title}>
              {isVictory ? 'Vitória da Vigília!' : 'A Vigília Caiu'}
            </h2>
            <p className={styles.reason}>
              {missionName} — {reason ?? (isVictory ? 'Objetivo concluído.' : 'A horda venceu.')}
            </p>
          </div>
        </div>

        <div className={styles.statsGrid}>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Rodada Final</span>
            <span className={styles.statValue}>{round}</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Zumbis Eliminados</span>
            <span className={styles.statValue}>{stats.enemiesEliminated}</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>XP Acumulado</span>
            <span className={styles.statValue}>{stats.totalXpEarned}</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Buscas / Portas</span>
            <span className={styles.statValue}>
              {stats.searchesPerformed} / {stats.doorsOpened}
            </span>
          </div>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onBackToSetup}
          >
            <Settings size={15} aria-hidden="true" />
            Alterar Setup Solo
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={onRestart}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Jogar Novamente
          </button>
        </div>
      </div>
    </div>
  )
}
