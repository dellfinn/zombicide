import { Flame, Shield } from '../../icons'
import { OrnateButton } from '../OrnateButton'
import { OrnateFrame } from '../OrnateFrame'
import { classifyRollOutcomes } from '../uiKitHelpers'
import styles from '../uiKit.module.css'
import { Die3D } from './Die3D'
import type { ArmorRollOverlayProps } from './types'

export function ArmorRollOverlay({
  survivorName,
  armorTarget,
  rolls,
  canRerollWithShield = false,
  onRerollShield,
  onAccept,
}: ArmorRollOverlayProps) {
  const outcomes = classifyRollOutcomes(rolls, armorTarget)
  const wounds = outcomes.filter((o) => !o.success).length

  return (
    <div className={styles.overlayStage} role="dialog" aria-label={`Rolagem de armadura de ${survivorName}`}>
      <div className={styles.armorModalShell}>
        {/* Placa de título elevada no topo */}
        <div className={styles.armorTitlePlaque}>
          ATAQUE ZUMBI · ARMADURA DE {survivorName.toUpperCase()} ({armorTarget}+)
        </div>

        <OrnateFrame variant="bronze" padding="lg" glow className={styles.armorModalFrame}>
          <div className={styles.armorCardsRow}>
            {outcomes.map((die, idx) => (
              <div
                key={idx}
                className={
                  die.success
                    ? `${styles.armorDieCard} ${styles.armorDieCardBlocked}`
                    : `${styles.armorDieCard} ${styles.armorDieCardWound}`
                }
                style={{ animationDelay: `${idx * 100}ms` }}
              >
                <Die3D
                  value={die.value}
                  variant={die.success ? 'blocked' : 'wound'}
                  size={74}
                />
                <span
                  className={
                    die.success
                      ? `${styles.armorPill} ${styles.armorPillBlocked}`
                      : `${styles.armorPill} ${styles.armorPillWound}`
                  }
                >
                  {die.success ? (
                    <>
                      <Shield size={11} aria-hidden="true" />
                      BLOQUEADO
                    </>
                  ) : (
                    <>
                      <Flame size={11} aria-hidden="true" />
                      1 FERIMENTO
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className={styles.armorActionsRow}>
            {canRerollWithShield && onRerollShield ? (
              <OrnateButton variant="shield" size="sm" icon={<Shield size={14} />} onClick={onRerollShield}>
                Rerrolar com Escudo (1x)
              </OrnateButton>
            ) : null}
            {onAccept ? (
              <OrnateButton variant={wounds > 0 ? 'default' : 'primary'} size="sm" onClick={onAccept}>
                {wounds > 0 ? `Aceitar (${wounds} ferimento${wounds > 1 ? 's' : ''})` : 'Sem ferimentos!'}
              </OrnateButton>
            ) : null}
          </div>
        </OrnateFrame>
      </div>
    </div>
  )
}
