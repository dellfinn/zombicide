import type { ReactNode } from 'react'
import { ChevronLeft } from '../../icons'
import styles from './screenKit.module.css'

export interface ScreenBackdropProps {
  readonly title?: string
  readonly eyebrow?: string
  readonly subtitle?: string
  readonly backLabel?: string
  readonly onBack?: () => void
  readonly headerRight?: ReactNode
  readonly hideHeader?: boolean
  readonly className?: string
  readonly children: ReactNode
}

export function ScreenBackdrop({
  title,
  eyebrow = 'Vigília de Cinzas',
  subtitle,
  backLabel = 'Home',
  onBack,
  headerRight,
  hideHeader = false,
  className,
  children,
}: ScreenBackdropProps) {
  return (
    <div className={[styles.backdrop, className ?? ''].filter(Boolean).join(' ')}>
      <div className={styles.backdropInner}>
        {!hideHeader && title ? (
          <div className={styles.topHeader} role="banner">
            <div className={styles.headerLeft}>
              {onBack ? (
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={onBack}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  {backLabel}
                </button>
              ) : null}
            </div>

            <div className={styles.headerCenter}>
              {eyebrow ? <span className={styles.eyebrow}>{eyebrow}</span> : null}
              <h1 className={styles.pageTitle}>{title}</h1>
              {subtitle ? <p className={styles.pageSubtitle}>{subtitle}</p> : null}
            </div>

            <div className={styles.headerRight}>{headerRight}</div>
          </div>
        ) : null}

        {children}
      </div>
    </div>
  )
}
