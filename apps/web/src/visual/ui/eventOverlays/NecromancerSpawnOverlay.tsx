import { Skull, Sparkles } from "../../icons";
import { OrnateButton } from "../OrnateButton";
import { OrnateFrame } from "../OrnateFrame";
import necromancerCardArt from "../assets/overlays/necromancer-card-art.webp";
import styles from "../uiKit.module.css";
import type { NecromancerSpawnOverlayProps } from "./types";

export function NecromancerSpawnOverlay({
  zoneLabel,
  bonusEscortText,
  activeNecromancersCount = 1,
  onConfirm,
}: NecromancerSpawnOverlayProps) {
  return (
    <div className={styles.overlayStage} role="alert">
      {/* Faixa superior ornamental */}
      <div className={styles.necromancerTopBanner}>
        <Sparkles size={15} color="#6ee7b7" aria-hidden="true" />
        <span>NECROMANTE SURGIU!</span>
        <Sparkles size={15} color="#c084fc" aria-hidden="true" />
      </div>

      {/* Cartas em leque com aura violeta/esmeralda */}
      <div className={styles.necromancerFan}>
        <OrnateFrame
          variant="arcane"
          padding="none"
          className={`${styles.cardFlipIn} ${styles.necromancerMainCard}`}
        >
          <div className={styles.necromancerCardTop}>
            <div className={styles.necromancerCardName}>NECROMANTE</div>
            <div className={styles.necromancerCardType}>{zoneLabel}</div>
          </div>
          <div className={styles.necromancerArtBox}>
            <img
              src={necromancerCardArt}
              alt="Ilustração do Necromante"
              className={styles.necromancerArt}
            />
            <div className={styles.necromancerArtCaption}>
              {activeNecromancersCount > 1
                ? "Necromantes ativos ganham ativação extra!"
                : "Elimine-o antes que fuja para fechar 1 Zona de Spawn."}
            </div>
          </div>
        </OrnateFrame>

        <OrnateFrame
          variant="arcane"
          padding="sm"
          className={`${styles.cardFlipIn} ${styles.necromancerBonusCard}`}
          style={{ animationDelay: "140ms" }}
        >
          <div className={styles.necromancerBonusBadge}>+1 SPAWN BÔNUS</div>
          <div className={styles.necromancerBonusBody}>
            <Skull size={26} color="#a7f3d0" aria-hidden="true" />
            <div className={styles.necromancerBonusText}>{bonusEscortText}</div>
            <div className={styles.necromancerBonusHint}>
              Entram imediatamente na escolta do Necromante.
            </div>
          </div>
        </OrnateFrame>
      </div>

      {onConfirm ? (
        <OrnateButton variant="arcane" size="sm" onClick={onConfirm}>
          Confirmar Aparição
        </OrnateButton>
      ) : null}
    </div>
  );
}
