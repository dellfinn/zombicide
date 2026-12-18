import { Flame } from '../icons'
import {
  DANGER_META,
  computeDangerTrackPercent,
  resolveDangerLevelFromXp,
  type DangerLevel,
} from './uiKitHelpers'
import styles from './uiKit.module.css'

export interface HealthPipsProps {
  readonly current: number
  readonly max?: number
}

export function HealthPips({ current, max = 3 }: HealthPipsProps) {
  const safeCurrent = Math.max(0, Math.min(max, current))
  return (
    <div className={styles.pipsRow} aria-label={`Vida: ${safeCurrent} de ${max}`}>
      {Array.from({ length: max }, (_, idx) => (
        <span
          key={idx}
          className={idx < safeCurrent ? styles.hpPip : `${styles.hpPip} ${styles.hpPipEmpty}`}
          title={idx < safeCurrent ? 'Vida ativa' : 'Ferimento sofrido'}
        />
      ))}
    </div>
  )
}

export interface ActionPipsProps {
  readonly remaining: number
  readonly max?: number
}

export function ActionPips({ remaining, max = 3 }: ActionPipsProps) {
  const slots = Math.max(max, remaining)
  return (
    <div className={styles.pipsRow} aria-label={`Ações restantes: ${remaining} de ${slots}`}>
      {Array.from({ length: slots }, (_, idx) => (
        <span
          key={idx}
          className={idx < remaining ? styles.apPip : `${styles.apPip} ${styles.apPipSpent}`}
          title={idx < remaining ? 'PA disponível' : 'PA gasto'}
        />
      ))}
    </div>
  )
}

export interface DangerBadgeProps {
  readonly level: DangerLevel
  readonly round?: number
}

export function DangerBadge({ level, round }: DangerBadgeProps) {
  const meta = DANGER_META[level]
  return (
    <span
      className={styles.dangerBadge}
      style={{ color: meta.colorHex }}
      aria-label={`Perigo da mesa: ${meta.label}`}
    >
      <Flame size={13} aria-hidden="true" />
      <span>
        Perigo: {meta.label}
        {round !== undefined ? ` · Rodada ${round}` : ''}
      </span>
    </span>
  )
}

export interface DangerTrackBarProps {
  readonly xp: number
  readonly showLabels?: boolean
}

export function DangerTrackBar({ xp, showLabels = true }: DangerTrackBarProps) {
  const activeLevel = resolveDangerLevelFromXp(xp)
  const meta = DANGER_META[activeLevel]
  const percent = computeDangerTrackPercent(xp)

  return (
    <div
      className={styles.dangerTrackWrap}
      aria-label={`Experiência: ${xp} XP (${meta.label})`}
    >
      {showLabels ? (
        <div className={styles.dangerTrackMeta}>
          <span>Trilha de Perigo</span>
          <span style={{ color: meta.colorHex }}>
            {xp} XP · {meta.label}
          </span>
        </div>
      ) : null}
      <div className={styles.dangerSegments}>
        <span
          className={`${styles.dangerSeg} ${styles.segBlue} ${
            activeLevel === 'blue' ? styles.dangerSegActive : ''
          }`}
        >
          0–6
        </span>
        <span
          className={`${styles.dangerSeg} ${styles.segYellow} ${
            activeLevel === 'yellow' ? styles.dangerSegActive : ''
          }`}
        >
          7–18
        </span>
        <span
          className={`${styles.dangerSeg} ${styles.segOrange} ${
            activeLevel === 'orange' ? styles.dangerSegActive : ''
          }`}
        >
          19–42
        </span>
        <span
          className={`${styles.dangerSeg} ${styles.segRed} ${
            activeLevel === 'red' ? styles.dangerSegActive : ''
          }`}
        >
          43
        </span>
        <span className={styles.dangerPointer} style={{ left: `${percent}%` }} />
      </div>
    </div>
  )
}
