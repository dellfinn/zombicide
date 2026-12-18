import { Shield, Skull, Sparkles, Swords, Target, X } from 'lucide-react'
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
  const toneClass = view.isHitSuccess ? styles.success : styles.miss

  return (
    <section
      className={
        className
          ? `${styles.banner} ${toneClass} ${className}`
          : `${styles.banner} ${toneClass}`
      }
      role="status"
      aria-live="polite"
      aria-label="Resultado do combate"
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Swords size={18} color="#e6be79" aria-hidden="true" />
          <h3 className={styles.headline}>{view.headline}</h3>
        </div>

        {onDismiss ? (
          <button
            type="button"
            className={styles.dismissButton}
            onClick={onDismiss}
            aria-label="Fechar resultado de combate"
          >
            <X size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className={styles.diceRow} aria-label="Dados rolados">
        <span className={styles.threshold}>Limiar {view.thresholdLabel}</span>
        {view.dice.map(die => (
          <span
            key={`${view.attackId}-die-${die.index}`}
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
        ))}
      </div>

      <div className={styles.summaryRow}>
        <span className={styles.statBadge}>
          <Target size={13} color="#e6be79" aria-hidden="true" />
          {view.hitsLabel}
        </span>

        <span
          className={
            view.armorBlocked
              ? `${styles.statBadge} ${styles.armorBadge}`
              : styles.statBadge
          }
        >
          <Shield size={13} aria-hidden="true" />
          {view.damageLabel}
        </span>

        {view.eliminatedLabel ? (
          <span className={`${styles.statBadge} ${styles.eliminatedBadge}`}>
            <Skull size={13} aria-hidden="true" />
            {view.eliminatedLabel}
          </span>
        ) : null}

        <span className={`${styles.statBadge} ${styles.xpBadge}`}>
          <Sparkles size={13} aria-hidden="true" />
          {view.xpLabel}
        </span>
      </div>
    </section>
  )
}
