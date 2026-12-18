import { Check, Skull } from '../icons'
import { getSurvivorCardAsset } from './survivorCardAssets'
import styles from './PartyTurnRail.module.css'
import type { PartyTurnRailProps } from './types'

export function PartyTurnRail({
  sheets,
  selectedCharacterId,
  onSelectCharacter,
  className,
}: PartyTurnRailProps) {
  if (sheets.length === 0) return null

  return (
    <nav
      className={className ? `${styles.rail} ${className}` : styles.rail}
      aria-label="Ordem de turno da companhia"
    >
      {sheets.map((sheet, idx) => {
        const asset = getSurvivorCardAsset(sheet.characterId, idx)
        const isSelected = sheet.characterId === selectedCharacterId
        const isDefeated = sheet.health <= 0
        const hasActed = !isDefeated && !sheet.isActiveTurn && sheet.actionsRemaining <= 0

        const stateLabel = isDefeated
          ? 'Derrotado'
          : sheet.isActiveTurn
            ? `Turno ativo · ${sheet.actionsRemaining} PA`
            : hasActed
              ? 'Já agiu neste turno'
              : `Aguardando · ${sheet.actionsRemaining} PA`

        const itemClass = [
          styles.avatarBtn,
          sheet.isActiveTurn ? styles.activeTurn : '',
          isSelected ? styles.selected : '',
          hasActed ? styles.acted : '',
          isDefeated ? styles.defeated : '',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <button
            key={sheet.characterId}
            type="button"
            className={itemClass}
            onClick={() => onSelectCharacter(sheet.characterId)}
            aria-pressed={isSelected}
            aria-label={`${sheet.name} — ${stateLabel}`}
            title={`${sheet.name} (${stateLabel})`}
            style={
              asset
                ? ({
                    '--peg-color': asset.pegColor,
                  } as React.CSSProperties)
                : undefined
            }
          >
            <span className={styles.portraitWrap}>
              {asset ? (
                <img
                  src={asset.portraitUrl}
                  alt={sheet.name}
                  className={styles.portraitImg}
                  draggable={false}
                />
              ) : (
                <span className={styles.portraitInitial}>
                  {sheet.name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </span>

            <span
              className={
                isDefeated
                  ? `${styles.badge} ${styles.badgeDead}`
                  : hasActed
                    ? `${styles.badge} ${styles.badgeDone}`
                    : sheet.isActiveTurn
                      ? `${styles.badge} ${styles.badgeActive}`
                      : styles.badge
              }
              aria-hidden="true"
            >
              {isDefeated ? (
                <Skull size={10} />
              ) : hasActed ? (
                <Check size={10} strokeWidth={3} />
              ) : (
                sheet.actionsRemaining
              )}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
