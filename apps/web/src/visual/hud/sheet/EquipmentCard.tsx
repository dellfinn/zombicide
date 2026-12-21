import { Crosshair, Dices, Footprints, Skull, Volume2 } from "../../icons";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../../packages/engine/scenarios";
import { EquipmentCardArt } from "../EquipmentCardArt";
import { formatItemSummaryText } from "../itemDetails";
import { getEquipmentCardStats } from "../survivorCardAssets";
import styles from "../CharacterSheetPanel.module.css";
import type { EquippedItemView } from "../types";

export interface EquipmentCardProps {
  readonly item: EquippedItemView | null;
  readonly emptyLabel: string;
  readonly compact?: boolean;
  readonly onClick?: () => void;
}

export function EquipmentCard({ item, emptyLabel, compact = false, onClick }: EquipmentCardProps) {
  if (!item) {
    return (
      <div className={compact ? `${styles.emptyBay} ${styles.emptyBayCompact}` : styles.emptyBay}>
        <span className={styles.emptyBayLabel}>{emptyLabel}</span>
      </div>
    );
  }

  const stats = getEquipmentCardStats(item);

  return (
    <button
      type="button"
      className={compact ? `${styles.equipCard} ${styles.equipCardCompact}` : styles.equipCard}
      onClick={onClick}
      title={formatItemSummaryText(item, DEFAULT_ITEM_DEFINITIONS)}
    >
      {/* Textura de pergaminho rachado + iluminação direcional da mesa */}
      <span className={styles.cardLightingOverlay} aria-hidden="true" />
      <span className={styles.cardGrainOverlay} aria-hidden="true" />

      <div className={styles.equipHeader}>
        <span className={styles.equipGemBlue} aria-hidden="true" />
        <span className={styles.equipName}>{item.name}</span>
        <span className={styles.equipGemRed} aria-hidden="true" />
      </div>

      <div className={styles.equipArt}>
        <div className={styles.equipArtFrame}>
          <EquipmentCardArt item={item} />
        </div>
        {stats.noisy ? (
          <span className={styles.noisyBadge} title="Arma barulhenta">
            <Volume2 size={10} aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {stats.armorText !== null && stats.armorText !== "" ? (
        <div className={styles.equipBanner}>{stats.armorText}</div>
      ) : (
        <div className={styles.equipStatsRow} aria-label="Atributos da carta">
          <div className={styles.equipStatCell} title="Alcance">
            <Footprints size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.range}</span>
          </div>
          <div className={styles.equipStatCell} title="Dados">
            <Dices size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.dice}</span>
          </div>
          <div className={styles.equipStatCell} title="Precisão">
            <Crosshair size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.accuracy}</span>
          </div>
          <div className={styles.equipStatCell} title="Dano">
            <Skull size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.damage}</span>
          </div>
        </div>
      )}
    </button>
  );
}
