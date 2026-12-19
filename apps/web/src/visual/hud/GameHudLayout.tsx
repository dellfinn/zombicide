import styles from './GameHudLayout.module.css'
import type { GameHudLayoutProps } from './types'

export function GameHudLayout({
  topLeftSlot,
  topSlot,
  bannerSlot,
  leftSlot,
  rightSlot,
  bottomSlot,
  logSlot,
  className,
  ariaLabel = 'Interface da partida',
}: GameHudLayoutProps) {
  return (
    <div
      className={className ? `${styles.overlay} ${className}` : styles.overlay}
      role="region"
      aria-label={ariaLabel}
    >
      {topLeftSlot ? <div className={styles.topLeftSlot}>{topLeftSlot}</div> : null}
      {topSlot ? <div className={styles.topSlot}>{topSlot}</div> : null}
      {bannerSlot ? <div className={styles.bannerSlot}>{bannerSlot}</div> : null}
      {leftSlot ? <div className={styles.leftSlot}>{leftSlot}</div> : null}
      {rightSlot ? <div className={styles.rightSlot}>{rightSlot}</div> : null}
      {logSlot ? <div className={styles.logSlot}>{logSlot}</div> : null}
      {bottomSlot ? <div className={styles.bottomSlot}>{bottomSlot}</div> : null}
    </div>
  )
}
