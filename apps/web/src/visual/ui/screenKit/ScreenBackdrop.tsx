import type { ReactNode } from 'react'
import { OrnateButton } from './OrnateDecor'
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
                <OrnateButton variant="secondary" onClick={onBack}>
                  <span aria-hidden="true" className={styles.backArrow}>←</span>
                  {backLabel}
                </OrnateButton>
              ) : null}
            </div>

            <div className={styles.headerCenterWrap}>
              {eyebrow ? (
                <div className={styles.headerEyebrowCrest}>
                  <span className={styles.headerScrollLeft} aria-hidden="true">
                    <svg width="34" height="18" viewBox="0 0 34 18" fill="none">
                      <path
                        d="M33 15C26 15 22 4 15 4C10 4 7 8 2 14M28 15C23 11 19 8 13 9"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <span className={styles.eyebrow}>{eyebrow}</span>
                  <span className={styles.headerScrollRight} aria-hidden="true">
                    <svg width="34" height="18" viewBox="0 0 34 18" fill="none">
                      <path
                        d="M1 15C8 15 12 4 19 4C24 4 27 8 32 14M6 15C11 11 15 8 21 9"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </div>
              ) : null}

              <div className={styles.headerCenter}>
                <span className={styles.headerFlourishLeft} aria-hidden="true">
                  <svg width="42" height="32" viewBox="0 0 42 32" fill="none">
                    <path
                      d="M41 4L28 16L41 28M34 8L22 16L34 24M24 16C18 16 14 9 9 9C5.5 9 3 11.5 3 14.5C3 17 5 18.8 7.5 18.8M24 16C18 16 14 23 9 23C5.5 23 3 20.5 3 17.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <h1 className={styles.pageTitle}>{title}</h1>
                <span className={styles.headerFlourishRight} aria-hidden="true">
                  <svg width="42" height="32" viewBox="0 0 42 32" fill="none">
                    <path
                      d="M1 4L14 16L1 28M8 8L20 16L8 24M18 16C24 16 28 9 33 9C36.5 9 39 11.5 39 14.5C39 17 37 18.8 34.5 18.8M18 16C24 16 28 23 33 23C36.5 23 39 20.5 39 17.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>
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
