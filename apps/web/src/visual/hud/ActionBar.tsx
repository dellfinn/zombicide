import { useEffect, useState, type DragEvent } from 'react'
import {
  Backpack,
  Crosshair,
  Dices,
  DoorOpen,
  Flame,
  Search,
  Shield,
  Swords,
} from '../icons'
import { DEFAULT_ITEM_DEFINITIONS } from '../../../../../packages/engine/scenarios'
import { EndTurnButton, OrnatePopover } from '../ui'
import { resolveDangerLevelFromXp } from '../ui/uiKitHelpers'
import wingLeftUrl from '../ui/assets/bottom/wing-left.svg'
import wingRightUrl from '../ui/assets/bottom/wing-right.svg'
import { EquipmentCardArt } from './EquipmentCardArt'
import { ItemDetailCard } from './ItemDetailCard'
import { resolveActionShortcut } from './actionShortcuts'
import { createHudActionIntent, formatCharacterSheet, mapActionBarItems } from './formatters'
import {
  computeItemActions,
  resolveInventoryDropAction,
  resolveItemDetails,
  type InventoryActionOption,
  type InventoryDragSource,
  type InventoryDropTarget,
  type ItemSlotLocation,
} from './itemDetails'
import styles from './ActionBar.module.css'
import type {
  ActionBarProps,
  EquippedItemView,
  HudActionKind,
  HudInventoryAction,
} from './types'

interface WeaponStatChips {
  readonly kind: 'weapon'
  readonly range: string
  readonly dice: string
  readonly accuracy: string
  readonly damage: string
}

interface ArmorStatChip {
  readonly kind: 'armor'
  readonly text: string
}

interface FallbackStatChip {
  readonly kind: 'fallback'
  readonly text: string
}

type EquipmentStatDisplay = WeaponStatChips | ArmorStatChip | FallbackStatChip

function resolveEquipmentStats(item: EquippedItemView): EquipmentStatDisplay {
  const def = DEFAULT_ITEM_DEFINITIONS[item.definitionId]
  const meta = def?.metadata as Record<string, unknown> | undefined

  if (meta) {
    const armor = meta.armorRoll ?? meta.armorValue ?? meta.armor ?? meta.saveThreshold
    if (typeof armor === 'number' || typeof armor === 'string') {
      return { kind: 'armor', text: `${armor}+ ARMADURA` }
    }

    const rangeMin = meta.rangeMin
    const rangeMax = meta.rangeMax
    const rangeSingle = meta.range
    let rangeText: string | null = null
    if (typeof rangeMin === 'number' && typeof rangeMax === 'number') {
      rangeText = rangeMin === rangeMax ? `${rangeMin}` : `${rangeMin}-${rangeMax}`
    } else if (rangeSingle !== undefined && rangeSingle !== null) {
      rangeText = String(rangeSingle)
    }

    const dice = meta.dice
    const accuracy = meta.accuracy
    const damage = meta.damage

    if (rangeText !== null || dice !== undefined || accuracy !== undefined || damage !== undefined) {
      return {
        kind: 'weapon',
        range: rangeText ?? '0',
        dice: dice !== undefined && dice !== null ? String(dice) : '1',
        accuracy: accuracy !== undefined && accuracy !== null ? `${accuracy}+` : '4+',
        damage: damage !== undefined && damage !== null ? String(damage) : '1',
      }
    }

    if (meta.illuminates) {
      return { kind: 'fallback', text: 'ILUMINAÇÃO' }
    }
    if (typeof meta.heal === 'number') {
      return { kind: 'fallback', text: `+${meta.heal} VIDA` }
    }
  }

  return { kind: 'fallback', text: item.category.toUpperCase() }
}

function formatStatsTooltip(item: EquippedItemView): string {
  const stats = resolveEquipmentStats(item)
  if (stats.kind === 'armor') return stats.text
  if (stats.kind === 'weapon') {
    return `Alc ${stats.range} · ${stats.dice}D · ${stats.accuracy} · Dano ${stats.damage}`
  }
  return stats.text
}

/**
 * Mapeia o XP para a posição visual exata sobre os 4 segmentos da trilha
 * (AZUL 0–6: 0–21%, AMARELO 7–18: 21–45%, LARANJA 19–42: 45–80%, VERMELHO 43+: 80–100%).
 */
function computeSegmentedXpPercent(xp: number): number {
  const safeXp = Math.max(0, xp)
  if (safeXp <= 6) {
    return 8 + (safeXp / 6) * 11
  }
  if (safeXp <= 18) {
    return 22.5 + ((safeXp - 7) / 11) * 21
  }
  if (safeXp <= 42) {
    return 46.5 + ((safeXp - 19) / 23) * 31.5
  }
  return Math.min(95, 82 + Math.min(safeXp - 43, 20) * 0.65)
}

function WingedBootIcon() {
  return (
    <svg viewBox="0 0 32 32" width={26} height={26} fill="none" aria-hidden="true">
      <path
        d="M11 6.5 L18.5 8 L17.5 16.5 L25.5 19.5 C26.8 20 27.5 21.2 27.2 22.6 L26.5 25 L8.2 25 L9.8 14.5 L11 6.5 Z"
        fill="currentColor"
      />
      <path
        d="M4.5 11.5 L10 12.8 L9.2 14.8 L3.8 13.5 Z M5.5 15.2 L9.6 16.2 L8.9 18 L4.8 17 Z"
        fill="currentColor"
        opacity="0.92"
      />
      <path d="M8.5 22.2 L26.2 22.2" stroke="#18120c" strokeWidth="1.4" />
      <path d="M12.2 10.5 L17.8 11.6" stroke="#18120c" strokeWidth="1.2" />
    </svg>
  )
}

function HandshakeIcon() {
  return (
    <svg viewBox="0 0 32 32" width={27} height={27} fill="none" aria-hidden="true">
      <path
        d="M3.5 13.5 L8.5 9.5 L13.5 11.5 L17.8 9.2 L23.5 10.2 L28.5 13.8 L25.2 19 L21.2 22.8 C20.3 23.6 19 23.6 18.1 22.8 L16.8 21.6 L15.4 22.8 C14.6 23.5 13.4 23.5 12.6 22.8 L8.2 18.8 L6.2 18.2 Z"
        fill="currentColor"
      />
      <path
        d="M13 11.8 L16.2 14.2 C16.9 14.7 16.8 15.7 16 16.1 L13.2 15.2"
        stroke="#18120c"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M17.2 16.8 L20.4 19.6 M15.2 18.4 L18.2 21.1 M13.4 19.8 L15.8 22"
        stroke="#18120c"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  )
}

function WarHornIcon() {
  return (
    <svg viewBox="0 0 32 32" width={26} height={26} fill="none" aria-hidden="true">
      <path
        d="M23.8 6.8 C25.2 7.2 26.2 8.4 26 9.8 C25.4 14.2 22.8 19.2 18.2 22.4 C14.8 24.8 10.6 25.6 6.4 25.2 C5.6 25.1 5.2 24.2 5.6 23.5 L6.4 22.2 C10.4 21.2 13.8 19.4 16.2 16.6 C18.2 14.2 19.6 10.8 20.6 7.4 C21 6.4 22.4 6.4 23.8 6.8 Z"
        fill="currentColor"
      />
      <ellipse
        cx="23.2"
        cy="8.6"
        rx="2.8"
        ry="1.7"
        transform="rotate(24 23.2 8.6)"
        fill="#24190d"
      />
      <path d="M16.5 16.2 L19.8 19.2" stroke="#18120c" strokeWidth="1.4" />
      <path d="M12.2 20.4 L14.4 23.6" stroke="#18120c" strokeWidth="1.3" />
    </svg>
  )
}

function SwapBadgeIcon() {
  return (
    <svg viewBox="0 0 16 16" width={11} height={11} fill="none" aria-hidden="true">
      <path
        d="M3 5.5 H12.5 M10 3 L12.8 5.5 L10 8 M13 10.5 H3.5 M6 8 L3.2 10.5 L6 13"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function getSlotShortLabel(slotLocation: ItemSlotLocation): string {
  switch (slotLocation) {
    case 'leftHand':
      return 'Mão Esquerda'
    case 'rightHand':
      return 'Mão Direita'
    case 'armor':
      return 'Armadura'
    case 'backpack':
      return 'Mochila'
  }
}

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
  const [hoveredItem, setHoveredItem] = useState<{
    readonly item: EquippedItemView
    readonly slotLocation: ItemSlotLocation
  } | null>(null)
  const [inspectedItem, setInspectedItem] = useState<{
    readonly instanceId: string
    readonly slotLocation: ItemSlotLocation
  } | null>(null)
  const [dragSource, setDragSource] = useState<InventoryDragSource | null>(null)
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null)

  useEffect(() => {
    setInspectedItem(null)
    setHoveredItem(null)
    setDragSource(null)
    setDragOverSlotKey(null)
  }, [sheet?.characterId])

  const buttons = mapActionBarItems(sheet, extraAvailability)
  const byKind = new Map(buttons.map(btn => [btn.kind, btn]))

  const moveBtn = byKind.get('move')
  const attackBtn = byKind.get('attack')
  const searchBtn = byKind.get('search')
  const doorBtn = byKind.get('open_door')
  const interactBtn = byKind.get('interact')
  const equipBtn = byKind.get('equip')
  const tradeBtn = byKind.get('trade')
  const endTurnBtn = byKind.get('end_turn')

  const formattedSheet = sheet ? formatCharacterSheet(sheet) : null
  const leftHand = formattedSheet?.handSlots[0]?.item ?? null
  const rightHand = formattedSheet?.handSlots[1]?.item ?? null
  const bodyArmor = formattedSheet?.armor ?? null
  const backpackSlots = formattedSheet?.backpackSlots ?? []
  const backpackUsed = backpackSlots.filter(s => s.item !== null).length
  const backpackMax = Math.max(3, backpackSlots.length)

  const xp = sheet?.xp ?? 0
  const dangerLevel = resolveDangerLevelFromXp(xp)
  const xpMarkerPercent = computeSegmentedXpPercent(xp)

  const inspectedEntry = (() => {
    if (!inspectedItem || !sheet) return null
    if (inspectedItem.slotLocation === 'leftHand' && leftHand?.instanceId === inspectedItem.instanceId) {
      return { item: leftHand, slotLocation: 'leftHand' as const }
    }
    if (inspectedItem.slotLocation === 'rightHand' && rightHand?.instanceId === inspectedItem.instanceId) {
      return { item: rightHand, slotLocation: 'rightHand' as const }
    }
    if (inspectedItem.slotLocation === 'armor' && bodyArmor?.instanceId === inspectedItem.instanceId) {
      return { item: bodyArmor, slotLocation: 'armor' as const }
    }
    if (inspectedItem.slotLocation === 'backpack') {
      const found = backpackSlots.find(s => s.item?.instanceId === inspectedItem.instanceId)?.item
      if (found) return { item: found, slotLocation: 'backpack' as const }
    }
    return null
  })()

  const trigger = (kind: HudActionKind | undefined, enabled: boolean | undefined) => {
    if (!sheet || !kind || !enabled || pendingAction !== null) return
    onIntent(createHudActionIntent(kind, sheet.characterId))
  }

  // Atalhos de teclado preservados: A, B, P, F, I, T, M, Enter
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!sheet || pendingAction !== null) return

      const target = e.target as HTMLElement | null
      const isDialogOpen =
        typeof document !== 'undefined' &&
        document.querySelector('[role="dialog"][aria-modal="true"]') !== null

      if (
        e.key === 'Enter' &&
        target instanceof HTMLElement &&
        (target.tagName === 'BUTTON' || target.tagName === 'A')
      ) {
        return
      }

      if (e.key === 'Escape' && inspectedEntry) {
        setInspectedItem(null)
        return
      }

      if (e.key === 'Escape' && isBackpackOpen) {
        setIsBackpackOpen(false)
        return
      }

      const primarySkill = activatableSkills[0]
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.repeat &&
        !isDialogOpen &&
        !(target?.isContentEditable) &&
        target?.tagName !== 'INPUT' &&
        target?.tagName !== 'TEXTAREA' &&
        target?.tagName !== 'SELECT' &&
        (e.key === 'h' || e.key === 'H') &&
        primarySkill?.enabled &&
        onActivateSkill
      ) {
        e.preventDefault()
        onActivateSkill(primarySkill.skillId)
        return
      }

      const resolved = resolveActionShortcut(
        {
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          repeat: e.repeat,
          targetTagName: target?.tagName ?? null,
          targetIsContentEditable: target?.isContentEditable ?? false,
          isDialogOpen,
        },
        {
          attack: Boolean(attackBtn?.enabled),
          search: Boolean(searchBtn?.enabled),
          open_door: Boolean(doorBtn?.enabled),
          interact: Boolean(interactBtn?.enabled),
          equip: Boolean(equipBtn?.enabled),
          trade: Boolean(tradeBtn?.enabled),
          move: Boolean(moveBtn?.enabled),
          end_turn: Boolean(endTurnBtn?.enabled),
        },
      )

      if (resolved) {
        e.preventDefault()
        onIntent(createHudActionIntent(resolved, sheet.characterId))
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    sheet,
    pendingAction,
    inspectedEntry,
    isBackpackOpen,
    activatableSkills,
    onActivateSkill,
    attackBtn?.enabled,
    searchBtn?.enabled,
    doorBtn?.enabled,
    interactBtn?.enabled,
    equipBtn?.enabled,
    tradeBtn?.enabled,
    moveBtn?.enabled,
    endTurnBtn?.enabled,
    onIntent,
  ])

  const isBusy = (kind: HudActionKind | undefined) =>
    kind !== undefined && pendingAction === kind

  const actionSlots = [
    {
      id: 'move',
      label: isBusy('move') ? '...' : 'MOVER',
      shortcut: 'M',
      btn: moveBtn,
      icon: <WingedBootIcon />,
      highlight: false,
    },
    {
      id: 'attack',
      label: isBusy('attack') ? '...' : 'ATACAR',
      shortcut: 'A',
      btn: attackBtn,
      icon: <Swords size={26} aria-hidden="true" />,
      highlight: true,
    },
    {
      id: 'search',
      label: isBusy('search') ? '...' : 'BUSCAR',
      shortcut: 'B',
      btn: searchBtn,
      icon: <Search size={25} aria-hidden="true" />,
      highlight: false,
    },
    {
      id: 'open_door',
      label: isBusy('open_door') ? '...' : 'PORTA',
      shortcut: 'P',
      btn: doorBtn,
      icon: <DoorOpen size={26} aria-hidden="true" />,
      highlight: false,
    },
    {
      id: 'trade',
      label: isBusy('trade') ? '...' : 'TROCAR',
      shortcut: 'T',
      btn: tradeBtn,
      icon: <HandshakeIcon />,
      highlight: false,
    },
    {
      id: 'interact',
      label: isBusy('interact') ? '...' : (interactBtn?.shortLabel ?? 'Farol').toUpperCase(),
      shortcut: 'F',
      btn: interactBtn,
      icon: <WarHornIcon />,
      highlight: Boolean(interactBtn?.enabled),
    },
  ]

  const endDisabled = !endTurnBtn?.enabled || pendingAction !== null
  const shouldPulseEnd =
    !endDisabled && Boolean(sheet && sheet.isActiveTurn && sheet.actionsRemaining <= 0)

  const handleItemClick = (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => {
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
  }

  const handleExecuteInventoryAction = (option: InventoryActionOption) => {
    if (!sheet || !inspectedEntry || !onInventoryAction || !option.enabled) return
    const itemId = inspectedEntry.item.instanceId
    let payload: HudInventoryAction
    switch (option.kind) {
      case 'equip':
        payload = {
          type: 'equip',
          characterId: sheet.characterId,
          instanceId: itemId,
          targetSlot: option.targetSlot,
        }
        break
      case 'unequip':
        payload = {
          type: 'unequip',
          characterId: sheet.characterId,
          instanceId: itemId,
        }
        break
      case 'swap':
        payload = {
          type: 'swap',
          characterId: sheet.characterId,
          instanceIdA: itemId,
          instanceIdB: option.swapWithInstanceId,
        }
        break
      case 'discard':
        payload = {
          type: 'discard',
          characterId: sheet.characterId,
          instanceId: itemId,
        }
        break
      case 'consume_food':
        payload = {
          type: 'consume_food',
          characterId: sheet.characterId,
          instanceId: itemId,
        }
        break
      case 'cast_enchantment':
        payload = {
          type: 'cast_enchantment',
          characterId: sheet.characterId,
          enchantmentId: option.enchantmentId,
          copyInstanceId: itemId,
        }
        break
    }
    onInventoryAction(payload)
    setInspectedItem(null)
  }

  const hoveredDetails = hoveredItem
    ? resolveItemDetails(hoveredItem.item, DEFAULT_ITEM_DEFINITIONS)
    : null

  const inspectedActionModel = inspectedEntry && sheet
    ? computeItemActions(
        inspectedEntry.item,
        inspectedEntry.slotLocation,
        sheet,
        DEFAULT_ITEM_DEFINITIONS,
        {
          freeReorganizeAllowed,
          castEnchantmentCopyIdsThisTurn,
        },
      )
    : null

  const canDragItems = Boolean(
    sheet &&
      onInventoryAction &&
      sheet.isActiveTurn &&
      (freeReorganizeAllowed || sheet.actionsRemaining >= 1),
  )

  const getDropActionForTarget = (target: InventoryDropTarget): HudInventoryAction | null => {
    if (!dragSource || !sheet) return null
    return resolveInventoryDropAction(dragSource, target, sheet, DEFAULT_ITEM_DEFINITIONS, {
      freeReorganizeAllowed,
    })
  }

  const handleDragStart = (
    e: DragEvent<HTMLElement>,
    item: EquippedItemView | null,
    slotLocation: ItemSlotLocation,
  ) => {
    if (!item || !canDragItems) {
      e.preventDefault()
      return
    }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', item.instanceId)
    setDragSource({ instanceId: item.instanceId, item, slotLocation })
    setHoveredItem(null)
    setInspectedItem(null)
  }

  const handleDragEnd = () => {
    setDragSource(null)
    setDragOverSlotKey(null)
  }

  const handleDragOverSlot = (
    e: DragEvent<HTMLElement>,
    slotKey: string,
    target: InventoryDropTarget,
  ) => {
    if (!dragSource) return
    e.preventDefault()
    const action = getDropActionForTarget(target)
    e.dataTransfer.dropEffect = action ? 'move' : 'none'
    if (dragOverSlotKey !== slotKey) {
      setDragOverSlotKey(slotKey)
    }
  }

  const handleDragLeaveSlot = (e: DragEvent<HTMLElement>, slotKey: string) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    if (dragOverSlotKey === slotKey) {
      setDragOverSlotKey(null)
    }
  }

  const handleDropOnSlot = (e: DragEvent<HTMLElement>, target: InventoryDropTarget) => {
    e.preventDefault()
    const action = getDropActionForTarget(target)
    setDragSource(null)
    setDragOverSlotKey(null)
    if (action && onInventoryAction) {
      onInventoryAction(action)
    }
  }

  const getSlotDragClass = (slotKey: string, target: InventoryDropTarget): string => {
    if (!dragSource) return ''
    if (target.existingItem && dragSource.instanceId === target.existingItem.instanceId) {
      return styles.draggingSource
    }
    const action = getDropActionForTarget(target)
    if (dragOverSlotKey === slotKey) {
      return action ? styles.dropTargetValid : styles.dropTargetInvalid
    }
    return action ? styles.dropTargetHint : ''
  }

  const isSlotInspected = (item: EquippedItemView | null, slotLocation: ItemSlotLocation) =>
    Boolean(
      item &&
        inspectedEntry &&
        inspectedEntry.item.instanceId === item.instanceId &&
        inspectedEntry.slotLocation === slotLocation,
    )

  const renderStatBar = (item: EquippedItemView | null, fallbackLabel?: string) => {
    if (!item) {
      return <span className={styles.statFallback}>{fallbackLabel ?? '—'}</span>
    }
    const stats = resolveEquipmentStats(item)
    if (stats.kind === 'weapon') {
      return (
        <span className={styles.weaponStatsRow}>
          <span className={styles.statChip} title="Alcance">
            <Swords size={10} aria-hidden="true" />
            <span>{stats.range}</span>
          </span>
          <span className={styles.statChip} title="Dados">
            <Dices size={10} aria-hidden="true" />
            <span>{stats.dice}</span>
          </span>
          <span className={styles.statChip} title="Precisão">
            <Crosshair size={10} aria-hidden="true" />
            <span>{stats.accuracy}</span>
          </span>
          <span className={styles.statChip} title="Dano">
            <Flame size={10} aria-hidden="true" />
            <span>{stats.damage}</span>
          </span>
        </span>
      )
    }
    return <span className={styles.statSingle}>{stats.text}</span>
  }

  return (
    <nav
      className={className ? `${styles.dock} ${className}` : styles.dock}
      aria-label="Barra tática do sobrevivente"
    >
      {/* Rich Hover Tooltip Card (non-interactive) */}
      {hoveredItem && hoveredDetails && !inspectedEntry && !dragSource && sheet ? (
        <div className={styles.itemTooltipAnchor}>
          <ItemDetailCard
            item={hoveredItem.item}
            details={hoveredDetails}
            slotLabel={getSlotShortLabel(hoveredItem.slotLocation)}
            footerHint={
              onInventoryAction
                ? 'Arraste para equipar/substituir ou clique para ações'
                : undefined
            }
          />
        </div>
      ) : null}

      {/* Interactive Item Inspector & Swap/Use Menu (opened on click) */}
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
            onClose={() => setInspectedItem(null)}
          />
        </div>
      ) : null}

      {/* Floating Backpack Popover (BG3 style above the Backpack button) */}
      {isBackpackOpen && sheet ? (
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
                const slotKey = `backpack-${slot.slotIndex}`
                const dropTarget: InventoryDropTarget = {
                  slotLocation: 'backpack',
                  existingItem: item,
                }
                const dragCls = getSlotDragClass(slotKey, dropTarget)
                if (!item) {
                  return (
                    <div key={`empty-${slot.slotIndex}`} className={styles.backpackSlotCol}>
                      <div
                        className={`${styles.backpackEmptySlot} ${dragCls}`}
                        data-drop-slot={slotKey}
                        onDragOver={e => handleDragOverSlot(e, slotKey, dropTarget)}
                        onDragLeave={e => handleDragLeaveSlot(e, slotKey)}
                        onDrop={e => handleDropOnSlot(e, dropTarget)}
                      >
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
                      draggable={canDragItems}
                      data-drop-slot={slotKey}
                      className={`${styles.backpackItemBtn} ${canDragItems ? styles.draggableSlot : ''} ${active ? styles.itemInspectorActive : ''} ${dragCls}`}
                      onClick={() => handleItemClick(item, 'backpack')}
                      onDragStart={e => handleDragStart(e, item, 'backpack')}
                      onDragEnd={handleDragEnd}
                      onDragOver={e => handleDragOverSlot(e, slotKey, dropTarget)}
                      onDragLeave={e => handleDragLeaveSlot(e, slotKey)}
                      onDrop={e => handleDropOnSlot(e, dropTarget)}
                      onMouseEnter={() => setHoveredItem({ item, slotLocation: 'backpack' })}
                      onMouseLeave={() =>
                        setHoveredItem(prev =>
                          prev?.item.instanceId === item.instanceId ? null : prev,
                        )
                      }
                      onFocus={() => setHoveredItem({ item, slotLocation: 'backpack' })}
                      onBlur={() =>
                        setHoveredItem(prev =>
                          prev?.item.instanceId === item.instanceId ? null : prev,
                        )
                      }
                      aria-label={`Mochila: ${item.name} (${formatStatsTooltip(item)})`}
                      aria-expanded={onInventoryAction ? active : undefined}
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
      ) : null}

      <div className={styles.chassisOuter}>
        {/* Left sculpted bronze wing */}
        <img src={wingLeftUrl} alt="" aria-hidden="true" className={styles.wingLeft} draggable={false} />

        {/* Main bronze-framed tactical bar */}
        <div className={styles.chassisMain}>
          {/* Left Section: Equipment Slots with Elevated Beveled Tabs */}
          <div className={styles.equipSection} aria-label="Equipamentos ativos">
            {/* Slot 1: Left Hand */}
            <div className={styles.equipSlotWrap}>
              <div className={styles.elevatedTab} aria-hidden="true">
                <span>MÃO ESQ.</span>
              </div>
              <button
                type="button"
                draggable={Boolean(leftHand && canDragItems)}
                data-drop-slot="leftHand"
                className={`${styles.equipCard} ${styles.equipCardPrimary} ${leftHand ? styles.equipCardFilled : styles.equipCardEmpty} ${leftHand && canDragItems ? styles.draggableSlot : ''} ${isSlotInspected(leftHand, 'leftHand') ? styles.itemInspectorActive : ''} ${getSlotDragClass('leftHand', { slotLocation: 'leftHand', existingItem: leftHand })}`}
                disabled={!onInventoryAction && (!leftHand || !sheet?.isActiveTurn)}
                aria-disabled={!leftHand || undefined}
                onClick={() => handleItemClick(leftHand, 'leftHand')}
                onDragStart={e => handleDragStart(e, leftHand, 'leftHand')}
                onDragEnd={handleDragEnd}
                onDragOver={e =>
                  handleDragOverSlot(e, 'leftHand', {
                    slotLocation: 'leftHand',
                    existingItem: leftHand,
                  })
                }
                onDragLeave={e => handleDragLeaveSlot(e, 'leftHand')}
                onDrop={e =>
                  handleDropOnSlot(e, {
                    slotLocation: 'leftHand',
                    existingItem: leftHand,
                  })
                }
                onMouseEnter={() =>
                  leftHand && setHoveredItem({ item: leftHand, slotLocation: 'leftHand' })
                }
                onMouseLeave={() =>
                  setHoveredItem(prev =>
                    prev?.item.instanceId === leftHand?.instanceId ? null : prev,
                  )
                }
                onFocus={() =>
                  leftHand && setHoveredItem({ item: leftHand, slotLocation: 'leftHand' })
                }
                onBlur={() =>
                  setHoveredItem(prev =>
                    prev?.item.instanceId === leftHand?.instanceId ? null : prev,
                  )
                }
                aria-label={
                  leftHand
                    ? `Mão Esquerda: ${leftHand.name} (${formatStatsTooltip(leftHand)})`
                    : 'Mão Esquerda: vazio'
                }
                aria-expanded={leftHand && onInventoryAction ? isSlotInspected(leftHand, 'leftHand') : undefined}
              >
                <span className={styles.equipCanvas}>
                  <span className={styles.equipArtWrap}>
                    {leftHand ? (
                      <EquipmentCardArt item={leftHand} />
                    ) : (
                      <span className={styles.equipEmptyIcon} aria-hidden="true">
                        <Swords size={26} />
                      </span>
                    )}
                  </span>
                  <span className={styles.equipName}>
                    {leftHand ? leftHand.name : 'VAZIO'}
                  </span>
                </span>
                <span className={styles.equipStatStrip}>
                  {renderStatBar(leftHand)}
                </span>
              </button>
            </div>

            <div className={styles.slotDivider} aria-hidden="true" />

            {/* Slot 2: Right Hand */}
            <div className={styles.equipSlotWrap}>
              <div className={styles.elevatedTab} aria-hidden="true">
                <span>MÃO DIR.</span>
              </div>
              <button
                type="button"
                draggable={Boolean(rightHand && canDragItems)}
                data-drop-slot="rightHand"
                className={`${styles.equipCard} ${styles.equipCardSecondary} ${rightHand ? styles.equipCardFilled : styles.equipCardEmpty} ${rightHand && canDragItems ? styles.draggableSlot : ''} ${isSlotInspected(rightHand, 'rightHand') ? styles.itemInspectorActive : ''} ${getSlotDragClass('rightHand', { slotLocation: 'rightHand', existingItem: rightHand })}`}
                disabled={!onInventoryAction && (!rightHand || !sheet?.isActiveTurn)}
                aria-disabled={!rightHand || undefined}
                onClick={() => handleItemClick(rightHand, 'rightHand')}
                onDragStart={e => handleDragStart(e, rightHand, 'rightHand')}
                onDragEnd={handleDragEnd}
                onDragOver={e =>
                  handleDragOverSlot(e, 'rightHand', {
                    slotLocation: 'rightHand',
                    existingItem: rightHand,
                  })
                }
                onDragLeave={e => handleDragLeaveSlot(e, 'rightHand')}
                onDrop={e =>
                  handleDropOnSlot(e, {
                    slotLocation: 'rightHand',
                    existingItem: rightHand,
                  })
                }
                onMouseEnter={() =>
                  rightHand && setHoveredItem({ item: rightHand, slotLocation: 'rightHand' })
                }
                onMouseLeave={() =>
                  setHoveredItem(prev =>
                    prev?.item.instanceId === rightHand?.instanceId ? null : prev,
                  )
                }
                onFocus={() =>
                  rightHand && setHoveredItem({ item: rightHand, slotLocation: 'rightHand' })
                }
                onBlur={() =>
                  setHoveredItem(prev =>
                    prev?.item.instanceId === rightHand?.instanceId ? null : prev,
                  )
                }
                aria-label={
                  rightHand
                    ? `Mão Direita: ${rightHand.name} (${formatStatsTooltip(rightHand)})`
                    : 'Mão Direita: vazio'
                }
                aria-expanded={rightHand && onInventoryAction ? isSlotInspected(rightHand, 'rightHand') : undefined}
              >
                <span className={styles.equipCanvas}>
                  <span className={styles.equipArtWrap}>
                    {rightHand ? (
                      <EquipmentCardArt item={rightHand} />
                    ) : (
                      <span className={styles.equipEmptyIcon} aria-hidden="true">
                        <Shield size={26} />
                      </span>
                    )}
                  </span>
                  <span className={styles.equipName}>
                    {rightHand ? rightHand.name : 'VAZIO'}
                  </span>
                </span>
                <span className={styles.equipStatStrip}>
                  {renderStatBar(rightHand)}
                </span>
              </button>
            </div>

            <div className={styles.slotDivider} aria-hidden="true" />

            {/* Slot 3: Body Armor (no elevated tab, label at bottom like BODY ARMOR) */}
            <div className={`${styles.equipSlotWrap} ${styles.equipSlotArmorWrap}`}>
              <button
                type="button"
                draggable={Boolean(bodyArmor && canDragItems)}
                data-drop-slot="armor"
                className={`${styles.equipCard} ${styles.equipCardArmor} ${bodyArmor ? styles.equipCardFilled : styles.equipCardEmpty} ${bodyArmor && canDragItems ? styles.draggableSlot : ''} ${isSlotInspected(bodyArmor, 'armor') ? styles.itemInspectorActive : ''} ${getSlotDragClass('armor', { slotLocation: 'armor', existingItem: bodyArmor })}`}
                disabled={!onInventoryAction && (!bodyArmor || !sheet?.isActiveTurn)}
                aria-disabled={!bodyArmor || undefined}
                onClick={() => handleItemClick(bodyArmor, 'armor')}
                onDragStart={e => handleDragStart(e, bodyArmor, 'armor')}
                onDragEnd={handleDragEnd}
                onDragOver={e =>
                  handleDragOverSlot(e, 'armor', {
                    slotLocation: 'armor',
                    existingItem: bodyArmor,
                  })
                }
                onDragLeave={e => handleDragLeaveSlot(e, 'armor')}
                onDrop={e =>
                  handleDropOnSlot(e, {
                    slotLocation: 'armor',
                    existingItem: bodyArmor,
                  })
                }
                onMouseEnter={() =>
                  bodyArmor && setHoveredItem({ item: bodyArmor, slotLocation: 'armor' })
                }
                onMouseLeave={() =>
                  setHoveredItem(prev =>
                    prev?.item.instanceId === bodyArmor?.instanceId ? null : prev,
                  )
                }
                onFocus={() =>
                  bodyArmor && setHoveredItem({ item: bodyArmor, slotLocation: 'armor' })
                }
                onBlur={() =>
                  setHoveredItem(prev =>
                    prev?.item.instanceId === bodyArmor?.instanceId ? null : prev,
                  )
                }
                aria-label={
                  bodyArmor
                    ? `Armadura: ${bodyArmor.name} (${formatStatsTooltip(bodyArmor)})`
                    : 'Armadura: vazio'
                }
                aria-expanded={bodyArmor && onInventoryAction ? isSlotInspected(bodyArmor, 'armor') : undefined}
              >
                <span className={`${styles.equipCanvas} ${styles.equipCanvasArmor}`}>
                  <span className={styles.equipArtWrapArmor}>
                    {bodyArmor ? (
                      <EquipmentCardArt item={bodyArmor} />
                    ) : (
                      <span className={styles.equipEmptyIcon} aria-hidden="true">
                        <Shield size={28} />
                      </span>
                    )}
                  </span>
                </span>
                <span className={styles.equipStatStrip}>
                  {bodyArmor ? (
                    renderStatBar(bodyArmor, 'ARMADURA')
                  ) : (
                    <span className={styles.armorBottomLabel}>ARMADURA</span>
                  )}
                </span>
              </button>
            </div>
          </div>

          {/* Sculpted Bronze Divider between Equipment & Actions */}
          <div className={styles.sectionDivider} aria-hidden="true">
            <span className={styles.sectionDividerCrest} />
          </div>

          {/* Center Section: Integrated 4-Color Danger Track + Sculpted Action Tiles */}
          <div className={styles.actionsSection}>
            {/* Integrated 4-Color Danger Track along the top bevel + Floating XP Shield */}
            <div
              className={styles.dangerTrackBevel}
              aria-label={`Experiência: ${xp} XP`}
            >
              <div
                className={styles.xpShieldAnchor}
                style={{ left: `${xpMarkerPercent}%` }}
              >
                <div className={styles.xpShieldTag}>
                  <span>XP: {xp}</span>
                </div>
                <span className={styles.xpShieldPointer} aria-hidden="true" />
              </div>

              <div className={styles.dangerTrackSegments}>
                <span
                  className={`${styles.dangerSeg} ${styles.segBlue} ${
                    dangerLevel === 'blue' ? styles.dangerSegActive : ''
                  }`}
                >
                  AZUL 0–6
                </span>
                <span
                  className={`${styles.dangerSeg} ${styles.segYellow} ${
                    dangerLevel === 'yellow' ? styles.dangerSegActive : ''
                  }`}
                >
                  AMARELO 7–18
                </span>
                <span
                  className={`${styles.dangerSeg} ${styles.segOrange} ${
                    dangerLevel === 'orange' ? styles.dangerSegActive : ''
                  }`}
                >
                  LARANJA 19–42
                </span>
                <span
                  className={`${styles.dangerSeg} ${styles.segRed} ${
                    dangerLevel === 'red' ? styles.dangerSegActive : ''
                  }`}
                >
                  VERMELHO 43+
                </span>
              </div>
            </div>

            {/* Row of Sculpted Action Buttons with Labels Below Squares */}
            <div className={styles.actionsRow}>
              {actionSlots.map(slot => {
                const disabled = !slot.btn?.enabled || pendingAction !== null
                const isModeActive = slot.btn?.kind !== undefined && activeMode === slot.btn.kind
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={`${styles.actionBtn} ${slot.highlight && !disabled ? styles.actionBtnPrimary : ''} ${isModeActive ? styles.actionBtnActive : ''}`}
                    disabled={disabled}
                    aria-disabled={disabled}
                    aria-pressed={isModeActive ? true : undefined}
                    aria-keyshortcuts={slot.shortcut}
                    title={`${slot.label} [${slot.shortcut}] — ${slot.btn?.disabledReason ?? 'Executar ação (1 PA)'}`}
                    onClick={() => trigger(slot.btn?.kind, slot.btn?.enabled)}
                  >
                    <span className={styles.actionSquare}>
                      <kbd className={styles.keyBadge} aria-hidden="true">
                        {slot.shortcut}
                      </kbd>
                      <span className={styles.actionIcon}>{slot.icon}</span>
                    </span>
                    <span className={styles.actionLabel}>{slot.label}</span>
                  </button>
                )
              })}

              {activatableSkills.map((skill, idx) => {
                const disabled = !skill.enabled || pendingAction !== null
                const shortcut = idx === 0 ? 'H' : String(idx + 1)
                const costLabel = skill.apCost > 0 ? `${skill.apCost} PA` : 'Grátis'
                return (
                  <button
                    key={`skill-${skill.skillId}`}
                    type="button"
                    className={`${styles.actionBtn} ${!disabled ? styles.actionBtnPrimary : ''} ${skill.isActive ? styles.actionBtnActive : ''}`}
                    disabled={disabled}
                    aria-disabled={disabled}
                    aria-pressed={skill.isActive ? true : undefined}
                    aria-keyshortcuts={shortcut}
                    title={`${skill.name} [${shortcut}] (${costLabel}) — ${skill.disabledReason ?? skill.description}`}
                    onClick={() => {
                      if (!disabled && onActivateSkill) {
                        onActivateSkill(skill.skillId)
                      }
                    }}
                  >
                    <span className={styles.actionSquare}>
                      <kbd className={styles.keyBadge} aria-hidden="true">
                        {shortcut}
                      </kbd>
                      <span className={styles.actionIcon}>
                        <Flame size={25} aria-hidden="true" />
                      </span>
                    </span>
                    <span className={styles.actionLabel}>{skill.shortLabel}</span>
                  </button>
                )
              })}

              <button
                type="button"
                data-drop-slot="backpack-button"
                className={`${styles.actionBtn} ${isBackpackOpen ? styles.actionBtnActive : ''} ${getSlotDragClass('backpack-button', { slotLocation: 'backpack', existingItem: null })}`}
                aria-expanded={isBackpackOpen}
                aria-label={`Abrir mochila (${backpackUsed}/${backpackMax})`}
                title={`Mochila (${backpackUsed}/${backpackMax}) — clique para abrir ou solte um item aqui para guardar`}
                onClick={() => setIsBackpackOpen(prev => !prev)}
                onDragOver={e =>
                  handleDragOverSlot(e, 'backpack-button', {
                    slotLocation: 'backpack',
                    existingItem: null,
                  })
                }
                onDragLeave={e => handleDragLeaveSlot(e, 'backpack-button')}
                onDrop={e =>
                  handleDropOnSlot(e, {
                    slotLocation: 'backpack',
                    existingItem: null,
                  })
                }
              >
                <span className={styles.actionSquare}>
                  <kbd className={styles.keyBadge} aria-hidden="true">
                    I
                  </kbd>
                  <span className={styles.actionIcon}>
                    <Backpack size={25} aria-hidden="true" />
                  </span>
                </span>
                <span className={styles.actionLabel}>
                  MOCHILA
                  <span className={styles.actionSubLabel}>
                    ({backpackUsed}/{backpackMax})
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Oversized Circular Golden End Turn Medallion breaking top/bottom contours */}
        <div className={styles.endTurnWrap}>
          <EndTurnButton
            label={isBusy('end_turn') ? 'AGUARDE' : 'ENCERRAR TURNO'}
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
