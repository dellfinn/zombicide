import { memo } from 'react'
import { DEFAULT_ITEM_DEFINITIONS } from '../../../../../../packages/engine/scenarios'
import { OrnatePopover } from '../../ui'
import { EquipmentCardArt } from '../EquipmentCardArt'
import type { ItemSlotLocation } from '../itemDetails'
import styles from '../ActionBar.module.css'
import type { EquippedItemView, FormattedEquipmentSlot } from '../types'
import { formatStatsTooltip, type HoveredItemEntry } from './helpers'
import { SwapBadgeIcon } from './icons'

export interface BackpackPopoverProps {
  readonly backpackSlots: readonly FormattedEquipmentSlot[]
  readonly backpackUsed: number
  readonly backpackMax: number
  readonly hasInventoryAction: boolean
  readonly isSlotInspected: (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => boolean
  readonly onItemClick: (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => void
  readonly onHoverEnter: (entry: HoveredItemEntry) => void
  readonly onHoverLeave: (instanceId: string | undefined) => void
}

export const BackpackPopover = memo(function BackpackPopover({
  backpackSlots,
  backpackUsed,
  backpackMax,
  hasInventoryAction,
  isSlotInspected,
  onItemClick,
  onHoverEnter,
  onHoverLeave,
}: BackpackPopoverProps) {
  return (
    <div className={styles.backpackAnchor}>
      <OrnatePopover
        title="MOCHILA"
        badge={`${backpackUsed}/${backpackMax}`}
        variant="bronze"
        className={styles.backpackPopover}
      >
        <div className={styles.backpackGrid}>
          {backpackSlots.map(slot => {
            const item = slot.item
            if (!item) {
              return (
                <div key={`empty-${slot.slotIndex}`} className={styles.backpackSlotCol}>
                  <div className={styles.backpackEmptySlot}>
                    <span className={styles.swapBadgeMuted} aria-hidden="true">
                      <SwapBadgeIcon />
                    </span>
                  </div>
                  <span className={styles.backpackEmptyLabel}>VAZIO</span>
                </div>
              )
            }
            const active = isSlotInspected(item, 'backpack')
            return (
              <div key={item.instanceId} className={styles.backpackSlotCol}>
                <button
                  type="button"
                  className={`${styles.backpackItemBtn} ${active ? styles.itemInspectorActive : ''}`}
                  onClick={() => onItemClick(item, 'backpack')}
                  onMouseEnter={() => onHoverEnter({ item, slotLocation: 'backpack' })}
                  onMouseLeave={() => onHoverLeave(item.instanceId)}
                  onFocus={() => onHoverEnter({ item, slotLocation: 'backpack' })}
                  onBlur={() => onHoverLeave(item.instanceId)}
                  aria-label={`Mochila: ${item.name} (${formatStatsTooltip(item, DEFAULT_ITEM_DEFINITIONS)})`}
                  aria-expanded={hasInventoryAction ? active : undefined}
                >
                  <span className={styles.swapBadge} aria-hidden="true">
                    <SwapBadgeIcon />
                  </span>
                  <span className={styles.backpackArt}>
                    <EquipmentCardArt item={item} />
                  </span>
                </button>
                <span className={styles.backpackItemName}>{item.name}</span>
              </div>
            )
          })}
        </div>
      </OrnatePopover>
    </div>
  )
})
