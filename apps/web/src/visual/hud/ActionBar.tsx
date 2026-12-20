import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_ITEM_DEFINITIONS } from '../../../../../packages/engine/scenarios'
import { EndTurnButton } from '../ui'
import { resolveDangerLevelFromXp } from '../ui/uiKitHelpers'
import wingLeftUrl from '../ui/assets/bottom/wing-left.svg'
import wingRightUrl from '../ui/assets/bottom/wing-right.svg'
import { ItemDetailCard } from './ItemDetailCard'
import { BackpackPopover } from './actionBar/BackpackPopover'
import { EquipmentSlotsSection } from './actionBar/EquipmentSlotsSection'
import { TacticalActionsSection } from './actionBar/TacticalActionsSection'
import {
  buildInventoryActionPayload,
  buildTacticalActionSlots,
  computeSegmentedXpPercent,
  getSlotShortLabel,
  resolveInspectedEntry,
  type HoveredItemEntry,
  type InspectedItemRef,
} from './actionBar/helpers'
import { useActionBarShortcuts } from './actionBar/useActionBarShortcuts'
import { createHudActionIntent, formatCharacterSheet, mapActionBarItems } from './formatters'
import {
  computeItemActions,
  resolveItemDetails,
  type InventoryActionOption,
  type ItemSlotLocation,
} from './itemDetails'
import styles from './ActionBar.module.css'
import type { ActionBarProps, EquippedItemView, HudActionKind } from './types'

export function ActionBar({
  sheet,
  onIntent,
  onSelectItem,
  onInventoryAction,
  freeReorganizeAllowed = false,
  castEnchantmentCopyIdsThisTurn = [],
  activatableSkills = [],
  onActivateSkill,
  extraAvailability,
  pendingAction = null,
  activeMode = null,
  className,
}: ActionBarProps) {
  const [isBackpackOpen, setIsBackpackOpen] = useState(false)
  const [hoveredItem, setHoveredItem] = useState<HoveredItemEntry | null>(null)
  const [inspectedItem, setInspectedItem] = useState<InspectedItemRef | null>(null)

  useEffect(() => {
    setInspectedItem(null)
    setHoveredItem(null)
  }, [sheet?.characterId])

  const buttons = useMemo(
    () => mapActionBarItems(sheet, extraAvailability),
    [sheet, extraAvailability],
  )
  const byKind = useMemo(() => new Map(buttons.map(btn => [btn.kind, btn])), [buttons])
  const equipBtn = byKind.get('equip')
  const endTurnBtn = byKind.get('end_turn')

  const formattedSheet = useMemo(() => (sheet ? formatCharacterSheet(sheet) : null), [sheet])
  const leftHand = formattedSheet?.handSlots[0]?.item ?? null
  const rightHand = formattedSheet?.handSlots[1]?.item ?? null
  const bodyArmor = formattedSheet?.armor ?? null
  const backpackSlots = formattedSheet?.backpackSlots ?? []
  const backpackUsed = backpackSlots.filter(s => s.item !== null).length
  const backpackMax = Math.max(3, backpackSlots.length)

  const xp = sheet?.xp ?? 0
  const dangerLevel = resolveDangerLevelFromXp(xp)
  const xpMarkerPercent = computeSegmentedXpPercent(xp)

  const inspectedEntry = useMemo(
    () =>
      sheet
        ? resolveInspectedEntry(inspectedItem, leftHand, rightHand, bodyArmor, backpackSlots)
        : null,
    [sheet, inspectedItem, leftHand, rightHand, bodyArmor, backpackSlots],
  )

  const handleCloseInspector = useCallback(() => setInspectedItem(null), [])
  const handleCloseBackpack = useCallback(() => setIsBackpackOpen(false), [])
  const handleToggleBackpack = useCallback(() => setIsBackpackOpen(prev => !prev), [])

  useActionBarShortcuts({
    sheet,
    pendingAction,
    hasInspectedEntry: Boolean(inspectedEntry),
    isBackpackOpen,
    activatableSkills,
    onActivateSkill,
    onCloseInspector: handleCloseInspector,
    onCloseBackpack: handleCloseBackpack,
    onIntent,
    byKind,
  })

  const trigger = useCallback(
    (kind: HudActionKind | undefined, enabled: boolean | undefined) => {
      if (!sheet || !kind || !enabled || pendingAction !== null) return
      onIntent(createHudActionIntent(kind, sheet.characterId))
    },
    [sheet, pendingAction, onIntent],
  )

  const actionSlots = useMemo(
    () => buildTacticalActionSlots(byKind, pendingAction),
    [byKind, pendingAction],
  )

  const endDisabled = !endTurnBtn?.enabled || pendingAction !== null
  const shouldPulseEnd =
    !endDisabled && Boolean(sheet && sheet.isActiveTurn && sheet.actionsRemaining <= 0)

  const handleItemClick = useCallback(
    (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => {
      if (!sheet || !item) return
      if (onInventoryAction) {
        setHoveredItem(null)
        setInspectedItem(prev =>
          prev && prev.instanceId === item.instanceId && prev.slotLocation === slotLocation
            ? null
            : { instanceId: item.instanceId, slotLocation },
        )
        return
      }
      if (onSelectItem) {
        onSelectItem(sheet.characterId, item)
      } else if (equipBtn?.enabled) {
        onIntent({ type: 'equip', characterId: sheet.characterId, itemInstanceId: item.instanceId })
      }
    },
    [sheet, onInventoryAction, onSelectItem, equipBtn?.enabled, onIntent],
  )

  const handleHoverLeave = useCallback((instanceId: string | undefined) => {
    setHoveredItem(prev => (prev?.item.instanceId === instanceId ? null : prev))
  }, [])

  const handleExecuteInventoryAction = useCallback(
    (option: InventoryActionOption) => {
      if (!sheet || !inspectedEntry || !onInventoryAction || !option.enabled) return
      onInventoryAction(
        buildInventoryActionPayload(sheet.characterId, inspectedEntry.item.instanceId, option),
      )
      setInspectedItem(null)
    },
    [sheet, inspectedEntry, onInventoryAction],
  )

  const hoveredDetails = hoveredItem
    ? resolveItemDetails(hoveredItem.item, DEFAULT_ITEM_DEFINITIONS)
    : null

  const inspectedActionModel =
    inspectedEntry && sheet
      ? computeItemActions(
          inspectedEntry.item,
          inspectedEntry.slotLocation,
          sheet,
          DEFAULT_ITEM_DEFINITIONS,
          { freeReorganizeAllowed, castEnchantmentCopyIdsThisTurn },
        )
      : null

  const isSlotInspected = useCallback(
    (item: EquippedItemView | null, slotLocation: ItemSlotLocation) =>
      Boolean(
        item &&
          inspectedEntry &&
          inspectedEntry.item.instanceId === item.instanceId &&
          inspectedEntry.slotLocation === slotLocation,
      ),
    [inspectedEntry],
  )

  return (
    <nav
      className={className ? `${styles.dock} ${className}` : styles.dock}
      aria-label="Barra tática do sobrevivente"
    >
      {hoveredItem && hoveredDetails && !inspectedEntry && sheet ? (
        <div className={styles.itemTooltipAnchor}>
          <ItemDetailCard
            item={hoveredItem.item}
            details={hoveredDetails}
            slotLabel={getSlotShortLabel(hoveredItem.slotLocation)}
            footerHint={
              onInventoryAction
                ? 'Clique para ver ações (trocar, usar ou descartar)'
                : undefined
            }
          />
        </div>
      ) : null}

      {inspectedEntry && inspectedActionModel && sheet ? (
        <div className={styles.itemInspectorAnchor}>
          <ItemDetailCard
            item={inspectedEntry.item}
            details={inspectedActionModel.details}
            slotLabel={inspectedActionModel.slotLabel}
            isFreeReorganize={inspectedActionModel.isFreeReorganize}
            actions={inspectedActionModel.actions}
            note={inspectedActionModel.note}
            interactive
            onAction={handleExecuteInventoryAction}
            onClose={handleCloseInspector}
          />
        </div>
      ) : null}

      {isBackpackOpen && sheet ? (
        <BackpackPopover
          backpackSlots={backpackSlots}
          backpackUsed={backpackUsed}
          backpackMax={backpackMax}
          hasInventoryAction={Boolean(onInventoryAction)}
          isSlotInspected={isSlotInspected}
          onItemClick={handleItemClick}
          onHoverEnter={setHoveredItem}
          onHoverLeave={handleHoverLeave}
        />
      ) : null}

      <div className={styles.chassisOuter}>
        <img src={wingLeftUrl} alt="" aria-hidden="true" className={styles.wingLeft} draggable={false} />

        <div className={styles.chassisMain}>
          <EquipmentSlotsSection
            leftHand={leftHand}
            rightHand={rightHand}
            bodyArmor={bodyArmor}
            isActiveTurn={Boolean(sheet?.isActiveTurn)}
            hasInventoryAction={Boolean(onInventoryAction)}
            isSlotInspected={isSlotInspected}
            onItemClick={handleItemClick}
            onHoverEnter={setHoveredItem}
            onHoverLeave={handleHoverLeave}
          />

          <div className={styles.sectionDivider} aria-hidden="true">
            <span className={styles.sectionDividerCrest} />
          </div>

          <TacticalActionsSection
            xp={xp}
            dangerLevel={dangerLevel}
            xpMarkerPercent={xpMarkerPercent}
            actionSlots={actionSlots}
            activatableSkills={activatableSkills}
            pendingAction={pendingAction}
            activeMode={activeMode}
            isBackpackOpen={isBackpackOpen}
            backpackUsed={backpackUsed}
            backpackMax={backpackMax}
            onTriggerAction={trigger}
            onActivateSkill={onActivateSkill}
            onToggleBackpack={handleToggleBackpack}
          />
        </div>

        <div className={styles.endTurnWrap}>
          <EndTurnButton
            label={pendingAction === 'end_turn' ? 'AGUARDE' : 'ENCERRAR TURNO'}
            shortcutHint="Enter"
            disabled={endDisabled}
            pulse={shouldPulseEnd}
            className={styles.endTurnMedallion}
            onClick={() => trigger('end_turn', endTurnBtn?.enabled)}
          />
          <img
            src={wingRightUrl}
            alt=""
            aria-hidden="true"
            className={styles.wingRight}
            draggable={false}
          />
        </div>
      </div>
    </nav>
  )
}
