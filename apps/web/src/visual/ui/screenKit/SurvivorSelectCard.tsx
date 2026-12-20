import type { CSSProperties } from 'react'
import { getSurvivorCardAsset } from '../../hud/survivorCardAssets'
import { ActionPips, HealthPips } from '../SurvivorPips'
import styles from './screenKit.module.css'

export interface SurvivorSelectCardProps {
  readonly characterId: string
  readonly index?: number
  readonly name: string
  readonly role: string
  readonly startingWeapon?: string
  readonly blueSkill?: string
  readonly selected?: boolean
  readonly disabled?: boolean
  readonly taken?: boolean
  readonly orderNumber?: number | null
  readonly ownerLabel?: string | null
  readonly ownerIsSelf?: boolean
  readonly layout?: 'vertical' | 'horizontal'
  readonly showPips?: boolean
  readonly onClick?: () => void
}

export function SurvivorSelectCard({
  characterId,
  index = 0,
  name,
  role,
  startingWeapon,
  blueSkill,
  selected = false,
  disabled = false,
  taken = false,
  orderNumber = null,
  ownerLabel = null,
  ownerIsSelf = false,
  layout = 'vertical',
  showPips = true,
  onClick,
}: SurvivorSelectCardProps) {
  const asset = getSurvivorCardAsset(characterId, index)
  const cardStyle = asset
    ? ({ '--peg-color': asset.pegColor } as CSSProperties)
    : undefined

  const classes = [
    styles.survivorCard,
    layout === 'horizontal' ? styles.survivorCardHorizontal : '',
    selected ? styles.survivorCardSelected : '',
    taken ? styles.survivorCardTaken : '',
  ]
    .filter(Boolean)
    .join(' ')

  if (layout === 'vertical') {
    return (
      <button
        type="button"
        className={classes}
        style={cardStyle}
        aria-pressed={selected}
        disabled={disabled || taken}
        onClick={onClick}
      >
        <div className={styles.portraitStage}>
          {orderNumber !== null && orderNumber > 0 ? (
            <span className={styles.orderBadge} title={`Turno #${orderNumber}`}>
              {orderNumber}
            </span>
          ) : null}

          {asset ? (
            <img
              src={asset.portraitUrl}
              alt={name}
              className={styles.portraitImg}
            />
          ) : null}

          <div className={styles.portraitOverlay}>
            <span className={styles.survivorName}>
              {name}
              {selected ? ' ★' : ''}
            </span>
            {showPips ? (
              <div className={styles.survivorPipsRow}>
                <HealthPips current={3} max={3} />
                <ActionPips remaining={3} max={3} />
              </div>
            ) : null}
          </div>
        </div>

        <div className={styles.survivorFooterStrip}>
          <span className={styles.survivorRole}>{role}</span>
          {startingWeapon ? (
            <span className={styles.survivorWeapon} title={startingWeapon}>
              {startingWeapon}
            </span>
          ) : null}
          {blueSkill ? (
            <span className={styles.survivorSkill} title={blueSkill}>
              {blueSkill}
            </span>
          ) : null}
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      className={classes}
      style={cardStyle}
      aria-pressed={selected}
      disabled={disabled || taken}
      onClick={onClick}
    >
      {orderNumber !== null && orderNumber > 0 ? (
        <span className={styles.orderBadge} title={`Turno #${orderNumber}`}>
          {orderNumber}
        </span>
      ) : null}

      {asset ? (
        <div className={styles.portraitWrap}>
          <img
            src={asset.portraitUrl}
            alt={name}
            className={styles.portraitImg}
          />
        </div>
      ) : null}

      <div className={styles.survivorMeta}>
        <span className={styles.survivorName}>
          {name}
          {selected ? ' ★' : ''}
        </span>
        <span className={styles.survivorRole}>{role}</span>

        {showPips ? (
          <div className={styles.survivorPipsRow}>
            <HealthPips current={3} max={3} />
            <ActionPips remaining={3} max={3} />
          </div>
        ) : null}

        {ownerLabel ? (
          <span
            className={[
              styles.ownerPill,
              ownerIsSelf ? styles.ownerPillSelf : taken ? styles.ownerPillTaken : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {ownerLabel}
          </span>
        ) : null}
      </div>
    </button>
  )
}
