import type { ButtonHTMLAttributes, ReactNode } from 'react'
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
      {/* Cantoneira dupla externa */}
      <path
        d="M2 22V6C2 3.8 3.8 2 6 2H22"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Voluta barroca principal */}
      <path
        d="M5.5 24.5C5.5 16.5 7 11 11 8C14.5 5.4 19 5.5 24.5 5.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Espiral interna */}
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
      {/* Losango de canto */}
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
 * Escudo heráldico pontiagudo em bronze/ouro martelado com borda chanfrada
 * (padrão visual da referência 7d8a3c38).
 */
export function HeraldicShieldBadge({ number, title }: HeraldicShieldBadgeProps) {
  const gradOuterId = `shield-rim-${number}`
  const gradInnerId = `shield-body-${number}`
  return (
    <span className={styles.orderShieldWrap} title={title ?? `Turno #${number}`}>
      <svg
        width="34"
        height="40"
        viewBox="0 0 34 40"
        fill="none"
        aria-hidden="true"
        className={styles.orderShieldSvg}
      >
        <defs>
          <linearGradient id={gradOuterId} x1="17" y1="1" x2="17" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff1c4" />
            <stop offset="32%" stopColor="#e2b35b" />
            <stop offset="72%" stopColor="#9d6d29" />
            <stop offset="100%" stopColor="#5e3d12" />
          </linearGradient>
          <linearGradient id={gradInnerId} x1="17" y1="4" x2="17" y2="35" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6c512c" />
            <stop offset="48%" stopColor="#453219" />
            <stop offset="100%" stopColor="#261a0c" />
          </linearGradient>
        </defs>
        {/* Sombra projetada / contorno externo */}
        <path
          d="M17 1.5C13.4 4.2 8.2 5.3 3.2 5.5C2.5 5.5 2 6.1 2 6.8V17.6C2 26.8 8.3 33.8 16.3 38.2C16.7 38.4 17.3 38.4 17.7 38.2C25.7 33.8 32 26.8 32 17.6V6.8C32 6.1 31.5 5.5 30.8 5.5C25.8 5.3 20.6 4.2 17 1.5Z"
          fill={`url(#${gradOuterId})`}
          stroke="#211406"
          strokeWidth="1.2"
        />
        {/* Placa interna rebaixada em bronze escuro */}
        <path
          d="M17 4.4C13.9 6.6 9.4 7.5 4.8 7.8V17.4C4.8 25.2 10.1 31.2 17 35.1C23.9 31.2 29.2 25.2 29.2 17.4V7.8C24.6 7.5 20.1 6.6 17 4.4Z"
          fill={`url(#${gradInnerId})`}
          stroke="rgba(255, 232, 174, 0.42)"
          strokeWidth="0.9"
        />
        {/* Brilho sutil no topo do escudo */}
        <path
          d="M17 5.2C14.2 7.2 10.1 8 5.8 8.4V12.5C10.4 10.5 14.2 9.6 17 8.4C19.8 9.6 23.6 10.5 28.2 12.5V8.4C23.9 8 19.8 7.2 17 5.2Z"
          fill="rgba(255, 240, 198, 0.16)"
        />
      </svg>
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
 * e placa de título centralizada cavalgando a borda superior (referência 7d8a3c38).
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
          <span className={styles.crestWingLeft} aria-hidden="true">
            <svg width="26" height="22" viewBox="0 0 26 22" fill="none">
              <path
                d="M25 2L14 11L25 20M18 5L9 11L18 17M10 11H2M5 8L2 11L5 14"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <h2 className={styles.ornatePanelTitle}>{title}</h2>
          <span className={styles.crestWingRight} aria-hidden="true">
            <svg width="26" height="22" viewBox="0 0 26 22" fill="none">
              <path
                d="M1 2L12 11L1 20M8 5L17 11L8 17M16 11H24M21 8L24 11L21 14"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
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
 * Botão medieval esculpido com textura metálica martelada, borda dupla chanfrada
 * e ornamentos em filigrana / medalhões laterais.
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
        <span className={styles.ctaMedallionLeft} aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
            <circle cx="13" cy="13" r="10.5" stroke="currentColor" strokeWidth="1.6" fill="rgba(26,18,8,0.82)" />
            <circle cx="13" cy="13" r="6.2" stroke="currentColor" strokeWidth="1.1" opacity="0.85" />
            <circle cx="13" cy="13" r="2.6" fill="currentColor" />
          </svg>
        </span>
        <span className={styles.ctaLabelInner}>{children}</span>
        <span className={styles.ctaMedallionRight} aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
            <circle cx="13" cy="13" r="10.5" stroke="currentColor" strokeWidth="1.6" fill="rgba(26,18,8,0.82)" />
            <circle cx="13" cy="13" r="6.2" stroke="currentColor" strokeWidth="1.1" opacity="0.85" />
            <circle cx="13" cy="13" r="2.6" fill="currentColor" />
          </svg>
        </span>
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
      <FiligreeCorners size="sm" className={styles.btnFiligree} />
      <span className={styles.btnContent}>{children}</span>
    </button>
  )
}
