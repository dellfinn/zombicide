import type { ButtonHTMLAttributes } from 'react'
import endTurnEmblemUrl from './assets/end-turn-emblem.svg'
import styles from './uiKit.module.css'

export interface EndTurnButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label?: string
  readonly shortcutHint?: string
  readonly pulse?: boolean
}

export function EndTurnButton({
  label = 'Encerrar Turno',
  shortcutHint = 'E',
  pulse = false,
  className,
  type = 'button',
  ...rest
}: EndTurnButtonProps) {
  const classes = [
    styles.endTurnBtn,
    pulse ? styles.endTurnPulse : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type={type}
      className={classes}
      aria-label={`${label}${shortcutHint ? ` (${shortcutHint})` : ''}`}
      {...rest}
    >
      <img src={endTurnEmblemUrl} alt="" aria-hidden="true" className={styles.endTurnEmblem} />
      <span className={styles.endTurnLabel}>{label}</span>
      {shortcutHint ? <span className={styles.endTurnHint}>[{shortcutHint}]</span> : null}
    </button>
  )
}
