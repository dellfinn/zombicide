import { Backpack, Dices, Sparkles, Swords, Target, Trash2 } from "../../icons";
import { resolveEquipmentCardArt } from "../../hud/equipmentCardCatalog";
import { OrnateButton } from "../OrnateButton";
import aaahhZombieArt from "../assets/overlays/aaahh-zombie-art.webp";
import styles from "../uiKit.module.css";
import type { SearchRevealOverlayProps } from "./types";

export function SearchRevealOverlay({
  itemId,
  itemName,
  categoryLabel,
  imageSrc,
  isTrapAaahh = false,
  stats,
  description,
  onEquipHand,
  onStoreBackpack,
  onDiscard,
}: SearchRevealOverlayProps) {
  const resolvedArtSrc =
    imageSrc ?? resolveEquipmentCardArt({ definitionId: itemId, name: itemName }).src;

  if (isTrapAaahh) {
    return (
      <div className={styles.overlayStage} role="alert">
        <div className={`${styles.aaahhGlowWrap} ${styles.aaahhShake}`}>
          <div className={styles.aaahhCard}>
            <div className={styles.aaahhHeader}>
              <div className={styles.aaahhTitle}>AAAHH!!</div>
              <div className={styles.aaahhSub}>CARTA ARMADILHA (EMBOSCADA NA BUSCA)</div>
            </div>

            <div className={styles.aaahhArtWrap}>
              <img src={aaahhZombieArt} alt="Emboscada de zumbi" className={styles.aaahhArt} />
            </div>

            <div className={styles.aaahhRibbon}>EMBOSCADA!</div>
            <div className={styles.aaahhFoot}>+1 WALKER SURGE AQUI</div>
          </div>
        </div>

        {onDiscard ? (
          <OrnateButton variant="danger" size="md" onClick={onDiscard}>
            Entendi (+1 Walker)
          </OrnateButton>
        ) : null}
      </div>
    );
  }

  return (
    <dialog
      open
      className={styles.overlayStage}
      aria-label={`Carta encontrada: ${itemName}`}
      style={{
        border: "none",
        padding: 0,
        margin: 0,
        background: "transparent",
        maxWidth: "none",
        maxHeight: "none",
        color: "inherit",
      }}
    >
      <div className={`${styles.searchCard} ${styles.cardFlipIn}`}>
        <span
          className={`${styles.popoverCorner} ${styles.popoverCornerTL} ${styles.cornerGold}`}
          aria-hidden="true"
        />
        <span
          className={`${styles.popoverCorner} ${styles.popoverCornerTR} ${styles.cornerGold}`}
          aria-hidden="true"
        />
        <span
          className={`${styles.popoverCorner} ${styles.popoverCornerBL} ${styles.cornerGold}`}
          aria-hidden="true"
        />
        <span
          className={`${styles.popoverCorner} ${styles.popoverCornerBR} ${styles.cornerGold}`}
          aria-hidden="true"
        />

        <div className={styles.searchCardHeader}>
          <span className={styles.searchCardTitle}>{itemName.toUpperCase()}</span>
        </div>

        <div className={styles.searchCardCategory}>{categoryLabel}</div>

        <div className={styles.searchCardArtWrap}>
          <img src={resolvedArtSrc} alt={itemName} className={styles.searchCardArt} />
        </div>

        {description !== undefined && description.length > 0 ? (
          <p className={styles.searchCardDesc}>{description}</p>
        ) : null}

        <div className={styles.searchCardDivider} aria-hidden="true">
          <span className={styles.searchCardDiamond} />
        </div>

        {stats ? (
          <div className={styles.searchStatRow}>
            <div className={styles.searchStatCell}>
              <Target size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Alcance</span>
              <span className={styles.searchStatValue}>{stats.range}</span>
            </div>
            <div className={styles.searchStatCell}>
              <Dices size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Dados</span>
              <span className={styles.searchStatValue}>{stats.dice}</span>
            </div>
            <div className={styles.searchStatCell}>
              <Sparkles size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Precisão</span>
              <span className={styles.searchStatValue}>{stats.accuracy}</span>
            </div>
            <div className={styles.searchStatCell}>
              <Swords size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Dano</span>
              <span className={styles.searchStatValue}>{stats.damage}</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className={styles.searchActionsRow}>
        {onEquipHand ? (
          <OrnateButton
            variant="primary"
            size="sm"
            icon={<Swords size={14} />}
            onClick={onEquipHand}
          >
            Equipar Mão
          </OrnateButton>
        ) : null}
        {onStoreBackpack ? (
          <OrnateButton
            variant="default"
            size="sm"
            icon={<Backpack size={14} />}
            onClick={onStoreBackpack}
          >
            Guardar na Mochila
          </OrnateButton>
        ) : null}
        {onDiscard ? (
          <OrnateButton variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={onDiscard}>
            Descartar
          </OrnateButton>
        ) : null}
      </div>
    </dialog>
  );
}
