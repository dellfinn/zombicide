import { OrnateButton } from '../OrnateButton'
import extraActivationSkullArt from '../assets/overlays/extra-activation-skull.webp'
import styles from '../uiKit.module.css'
import type { ExtraActivationBannerProps } from './types'

export function ExtraActivationBanner({
  zombieTypeLabel,
  reason = 'Todos os zumbis deste tipo ativam imediatamente mais uma vez.',
  onDismiss,
}: ExtraActivationBannerProps) {
  return (
    <div className={styles.overlayStage} role="alert">
      <div className={`${styles.extraActivationWrap} ${styles.aaahhShake}`}>
        {/* Carta de caveira carmesim à esquerda */}
        <div className={styles.extraActivationCard} aria-hidden="true">
          <img
            src={extraActivationSkullArt}
            alt=""
            className={styles.extraActivationArt}
          />
          <span className={styles.extraActivationCardFrame} />
        </div>

        {/* Faixa heráldica carmesim horizontal */}
        <div className={styles.extraActivationRibbon}>
          <div className={styles.extraActivationRibbonInner}>
            <div className={styles.extraActivationHeadline}>
              ATIVAÇÃO EXTRA — TODOS OS {zombieTypeLabel.toUpperCase()}
            </div>
            <div className={styles.extraActivationSub}>{reason}</div>
          </div>
          {onDismiss ? (
            <OrnateButton variant="danger" size="sm" onClick={onDismiss}>
              OK
            </OrnateButton>
          ) : null}
        </div>
      </div>
    </div>
  )
}
