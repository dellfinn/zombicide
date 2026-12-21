import { memo, type DragEvent } from "react";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../../packages/engine/scenarios";
import { OrnatePopover } from "../../ui";
import { EquipmentCardArt } from "../EquipmentCardArt";
import type { InventoryDropTarget, ItemSlotLocation } from "../itemDetails";
import styles from "../ActionBar.module.css";
import type { EquippedItemView, FormattedEquipmentSlot } from "../types";
import { formatStatsTooltip, type HoveredItemEntry } from "./helpers";
import { SwapBadgeIcon } from "./icons";

export interface BackpackPopoverProps {
  readonly backpackSlots: readonly FormattedEquipmentSlot[];
  readonly backpackUsed: number;
  readonly backpackMax: number;
  readonly hasInventoryAction: boolean;
  readonly canDragItems: boolean;
  readonly isSlotInspected: (
    item: EquippedItemView | null,
    slotLocation: ItemSlotLocation,
  ) => boolean;
  readonly getSlotDragClass: (slotKey: string, target: InventoryDropTarget) => string;
  readonly onItemClick: (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => void;
  readonly onHoverEnter: (entry: HoveredItemEntry) => void;
  readonly onHoverLeave: (instanceId: string | undefined) => void;
  readonly onDragStart: (
    e: DragEvent<HTMLElement>,
    item: EquippedItemView | null,
    slotLocation: ItemSlotLocation,
  ) => void;
  readonly onDragEnd: () => void;
  readonly onDragOverSlot: (
    e: DragEvent<HTMLElement>,
    slotKey: string,
    target: InventoryDropTarget,
  ) => void;
  readonly onDragLeaveSlot: (e: DragEvent<HTMLElement>, slotKey: string) => void;
  readonly onDropOnSlot: (e: DragEvent<HTMLElement>, target: InventoryDropTarget) => void;
}

export const BackpackPopover = memo(function BackpackPopover({
  backpackSlots,
  backpackUsed,
  backpackMax,
  hasInventoryAction,
  canDragItems,
  isSlotInspected,
  getSlotDragClass,
  onItemClick,
  onHoverEnter,
  onHoverLeave,
  onDragStart,
  onDragEnd,
  onDragOverSlot,
  onDragLeaveSlot,
  onDropOnSlot,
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
          {backpackSlots.map((slot) => {
            const item = slot.item;
            const slotKey = `backpack-${slot.slotIndex}`;
            const dropTarget: InventoryDropTarget = {
              slotLocation: "backpack",
              existingItem: item,
            };
            const dragCls = getSlotDragClass(slotKey, dropTarget);
            if (!item) {
              return (
                <div key={`empty-${slot.slotIndex}`} className={styles.backpackSlotCol}>
                  <div
                    className={`${styles.backpackEmptySlot} ${dragCls}`}
                    data-drop-slot={slotKey}
                    onDragOver={(e) => {
                      onDragOverSlot(e, slotKey, dropTarget);
                    }}
                    onDragLeave={(e) => {
                      onDragLeaveSlot(e, slotKey);
                    }}
                    onDrop={(e) => {
                      onDropOnSlot(e, dropTarget);
                    }}
                  >
                    <span className={styles.swapBadgeMuted} aria-hidden="true">
                      <SwapBadgeIcon />
                    </span>
                  </div>
                  <span className={styles.backpackEmptyLabel}>VAZIO</span>
                </div>
              );
            }
            const active = isSlotInspected(item, "backpack");
            return (
              <div key={item.instanceId} className={styles.backpackSlotCol}>
                <button
                  type="button"
                  draggable={canDragItems}
                  data-drop-slot={slotKey}
                  className={`${styles.backpackItemBtn} ${canDragItems ? styles.draggableSlot : ""} ${active ? styles.itemInspectorActive : ""} ${dragCls}`}
                  onClick={() => {
                    onItemClick(item, "backpack");
                  }}
                  onDragStart={(e) => {
                    onDragStart(e, item, "backpack");
                  }}
                  onDragEnd={onDragEnd}
                  onDragOver={(e) => {
                    onDragOverSlot(e, slotKey, dropTarget);
                  }}
                  onDragLeave={(e) => {
                    onDragLeaveSlot(e, slotKey);
                  }}
                  onDrop={(e) => {
                    onDropOnSlot(e, dropTarget);
                  }}
                  onMouseEnter={() => {
                    onHoverEnter({ item, slotLocation: "backpack" });
                  }}
                  onMouseLeave={() => {
                    onHoverLeave(item.instanceId);
                  }}
                  onFocus={() => {
                    onHoverEnter({ item, slotLocation: "backpack" });
                  }}
                  onBlur={() => {
                    onHoverLeave(item.instanceId);
                  }}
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
            );
          })}
        </div>
      </OrnatePopover>
    </div>
  );
});
