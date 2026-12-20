import type { ButtonHTMLAttributes, ReactNode } from 'react'
import shieldBadgeImg from '../assets/screenKit/shield-badge-gold.webp'
import styles from './screenKit.module.css'

export interface FiligreeCornersProps {
  readonly size?: 'sm' | 'md' | 'lg'
  readonly active?: boolean
  readonly className?: string
}

/**
 * Quatro cantos ornamentais barrocos/medievais em filigrana dourada,
 * espelhados automaticamente nos 4 cantos do container pai (`position: relative`).
 */
export function FiligreeCorners({
  size = 'md',
  active = false,
  className,
}: FiligreeCornersProps) {
  const dim = size === 'sm' ? 18 : size === 'lg' ? 30 : 24
  const sizeClass =
    size === 'sm'
      ? styles.filigreeSm
      : size === 'lg'
        ? styles.filigreeLg
        : styles.filigreeMd

  const svg = (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={styles.filigreeSvg}
    >
      <path
        d="M2 22V6C2 3.8 3.8 2 6 2H22"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M5.5 24.5C5.5 16.5 7 11 11 8C14.5 5.4 19 5.5 24.5 5.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M6.5 14.5C6.5 10.5 9.8 7 14 7C16.2 7 17.6 8.2 17.6 9.8C17.6 11.2 16.5 12.2 15.1 12.2C13.9 12.2 13.1 11.4 13.1 10.3"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M14.5 6.5C10.5 6.5 7 9.8 7 14C7 16.2 8.2 17.6 9.8 17.6C11.2 17.6 12.2 16.5 12.2 15.1C12.2 13.9 11.4 13.1 10.3 13.1"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M5.2 2.4L8 5.2L5.2 8L2.4 5.2Z"
        fill="currentColor"
        opacity="0.92"
      />
    </svg>
  )

  return (
    <span
      aria-hidden="true"
      className={[
        styles.filigreeLayer,
        sizeClass,
        active ? styles.filigreeActive : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className={`${styles.filigreeCorner} ${styles.filigreeTL}`}>{svg}</span>
      <span className={`${styles.filigreeCorner} ${styles.filigreeTR}`}>{svg}</span>
      <span className={`${styles.filigreeCorner} ${styles.filigreeBL}`}>{svg}</span>
      <span className={`${styles.filigreeCorner} ${styles.filigreeBR}`}>{svg}</span>
    </span>
  )
}

export interface HeraldicShieldBadgeProps {
  readonly number: number
  readonly title?: string
}

/**
 * Escudo heráldico pontiagudo em bronze/ouro esculpido em relevo 3D
 * (textura pintada `shield-badge-gold.webp`).
 */
export function HeraldicShieldBadge({ number, title }: HeraldicShieldBadgeProps) {
  return (
    <span className={styles.orderShieldWrap} title={title ?? `Turno #${number}`}>
      <img
        src={shieldBadgeImg}
        alt=""
        aria-hidden="true"
        className={styles.orderShieldImg}
      />
      <span className={styles.orderShieldNumber}>{number}</span>
    </span>
  )
}

export interface OrnatePanelProps {
  readonly title: ReactNode
  readonly meta?: ReactNode
  readonly ariaLabel?: string
  readonly className?: string
  readonly children: ReactNode
}

/**
 * Painel escuro-ardósia com moldura dupla em ouro envelhecido, 4 cantos em filigrana
 * e placa de título barroca esculpida (`panel-crest-plate.webp`) cavalgando a borda superior.
 */
export function OrnatePanel({
  title,
  meta,
  ariaLabel,
  className,
  children,
}: OrnatePanelProps) {
  return (
    <div
      role="region"
      className={[styles.ornatePanel, className ?? ''].filter(Boolean).join(' ')}
      aria-label={ariaLabel}
    >
      <FiligreeCorners size="lg" />

      <div className={styles.ornatePanelCrestWrap}>
        <div className={styles.ornatePanelCrest}>
          <h2 className={styles.ornatePanelTitle}>{title}</h2>
        </div>
      </div>

      {meta ? <div className={styles.ornatePanelSubMeta}>{meta}</div> : null}

      <div className={styles.ornatePanelBody}>{children}</div>
    </div>
  )
}

export interface OrnateButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: 'secondary' | 'cta' | 'danger' | 'ready'
  readonly children: ReactNode
}

/**
 * Botão medieval com placa metálica esculpida em relevo 3D
 * (`btn-cta-gold.webp` / `btn-secondary-bronze.webp`).
 */
export function OrnateButton({
  variant = 'secondary',
  className,
  children,
  type = 'button',
  ...rest
}: OrnateButtonProps) {
  if (variant === 'cta') {
    return (
      <button
        type={type}
        className={[styles.btnCtaOrnate, className ?? ''].filter(Boolean).join(' ')}
        {...rest}
      >
        <span className={styles.ctaLabelInner}>{children}</span>
      </button>
    )
  }

  const variantClass =
    variant === 'danger'
      ? styles.btnDanger
      : variant === 'ready'
        ? styles.btnReady
        : styles.btnSecondary

  return (
    <button
      type={type}
      className={[variantClass, className ?? ''].filter(Boolean).join(' ')}
      {...rest}
    >
      <span className={styles.btnContent}>{children}</span>
    </button>
  )
}
