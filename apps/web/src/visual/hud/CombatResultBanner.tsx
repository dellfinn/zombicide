import { Shield, Skull, Sparkles, Swords, Target, X } from '../icons'
import { OrnateFrame } from '../ui'
import { formatCombatResult } from './formatters'
import styles from './CombatResultBanner.module.css'
import type { CombatResultBannerProps } from './types'

export function CombatResultBanner({
  result,
  onDismiss,
  className,
}: CombatResultBannerProps) {
  if (!result) return null

  const view = formatCombatResult(result)

  return (
    <OrnateFrame
      variant={view.isHitSuccess ? 'bronze' : 'crimson'}
      padding="md"
      glow={view.isHitSuccess}
      className={className ? `${styles.banner} ${className}` : styles.banner}
      role="status"
      aria-live="polite"
      aria-label="Resultado do combate"
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Swords size={16} color="#f5d996" aria-hidden="true" />
          <h3 className={styles.headline}>{view.headline}</h3>
        </div>

        {onDismiss ? (
          <button
            type="button"
            className={styles.dismissButton}
            onClick={onDismiss}
            aria-label="Fechar resultado de combate"
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className={styles.diceRow} aria-label="Dados rolados">
        {view.dice.map(die => (
          <div key={`${view.attackId}-die-${die.index}`} className={styles.dieWrap}>
            <span className={die.isHit ? styles.pillHit : styles.pillMiss}>
              {die.isHit ? 'ACERTO' : 'ERRO'}
            </span>
            <span
              className={`${styles.die} ${die.isHit ? styles.dieHit : styles.dieMiss}`}
              title={
                die.effective !== die.raw
                  ? `Dado ${die.raw} (efetivo ${die.effective})`
                  : `Dado ${die.raw}`
              }
              aria-label={`Dado ${die.index + 1}: ${die.effective} (${die.isHit ? 'acerto' : 'erro'})`}
            >
              {die.effective}
            </span>
          </div>
        ))}
      </div>

      <div className={styles.summaryRow}>
        <span className={styles.threshold}>Limiar {view.thresholdLabel}</span>
        <span className={styles.statBadge}>
          <Target size={12} color="#f5d996" aria-hidden="true" />
          {view.hitsLabel}
        </span>

        <span
          className={
            view.armorBlocked
              ? `${styles.statBadge} ${styles.armorBadge}`
              : styles.statBadge
          }
        >
          <Shield size={12} aria-hidden="true" />
          {view.damageLabel}
        </span>

        {view.eliminatedLabel ? (
          <span className={`${styles.statBadge} ${styles.eliminatedBadge}`}>
            <Skull size={12} aria-hidden="true" />
            {view.eliminatedLabel}
          </span>
        ) : null}

        <span className={`${styles.statBadge} ${styles.xpBadge}`}>
          <Sparkles size={12} aria-hidden="true" />
          {view.xpLabel}
        </span>
      </div>
    </OrnateFrame>
  )
}
