import { useEffect, useState } from 'react'
import {
  ArrowDownUp,
  Backpack,
  DoorOpen,
  Flame,
  Footprints,
  Search,
  Shield,
  Swords,
} from '../icons'
import { DEFAULT_ITEM_DEFINITIONS } from '../../../../../packages/engine/scenarios'
import { DangerTrackBar, EndTurnButton, OrnateFrame, OrnatePopover } from '../ui'
import { EquipmentCardArt } from './EquipmentCardArt'
import { resolveActionShortcut } from './actionShortcuts'
import { createHudActionIntent, formatCharacterSheet, mapActionBarItems } from './formatters'
import styles from './ActionBar.module.css'
import type { ActionBarProps, EquippedItemView, HudActionKind } from './types'

function formatCompactStats(item: EquippedItemView): string {
  const def = DEFAULT_ITEM_DEFINITIONS[item.definitionId]
  const meta = def?.metadata
  if (meta) {
    const armor = meta.armorValue ?? meta.armor ?? meta.saveThreshold
    if (typeof armor === 'number' || typeof armor === 'string') {
      return `${armor}+ ARMADURA`
    }
    const parts: string[] = []
    if (meta.range !== undefined && meta.range !== null) parts.push(`Alc ${meta.range}`)
    if (meta.dice !== undefined && meta.dice !== null) parts.push(`${meta.dice}D`)
    if (meta.accuracy !== undefined && meta.accuracy !== null) parts.push(`${meta.accuracy}+`)
    if (meta.damage !== undefined && meta.damage !== null) parts.push(`D${meta.damage}`)
    if (parts.length > 0) return parts.join(' · ')
  }
  return item.category.toUpperCase()
}

export function ActionBar({
  sheet,
  onIntent,
  onSelectItem,
  extraAvailability,
  pendingAction = null,
  className,
}: ActionBarProps) {
  const [isBackpackOpen, setIsBackpackOpen] = useState(false)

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

      if (e.key === 'Escape' && isBackpackOpen) {
        setIsBackpackOpen(false)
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
    isBackpackOpen,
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
      icon: <Footprints size={19} aria-hidden="true" />,
      highlight: false,
    },
    {
      id: 'attack',
      label: isBusy('attack') ? '...' : 'ATACAR',
      shortcut: 'A',
      btn: attackBtn,
      icon: <Swords size={19} aria-hidden="true" />,
      highlight: true,
    },
    {
      id: 'search',
      label: isBusy('search') ? '...' : 'BUSCAR',
      shortcut: 'B',
      btn: searchBtn,
      icon: <Search size={19} aria-hidden="true" />,
      highlight: false,
    },
    {
      id: 'open_door',
      label: isBusy('open_door') ? '...' : 'PORTA',
      shortcut: 'P',
      btn: doorBtn,
      icon: <DoorOpen size={19} aria-hidden="true" />,
      highlight: false,
    },
    {
      id: 'trade',
      label: isBusy('trade') ? '...' : 'TROCAR',
      shortcut: 'T',
      btn: tradeBtn,
      icon: <ArrowDownUp size={19} aria-hidden="true" />,
      highlight: false,
    },
    {
      id: 'interact',
      label: isBusy('interact') ? '...' : 'FAROL',
      shortcut: 'F',
      btn: interactBtn,
      icon: <Flame size={19} aria-hidden="true" />,
      highlight: Boolean(interactBtn?.enabled),
    },
  ]

  const endDisabled = !endTurnBtn?.enabled || pendingAction !== null
  const shouldPulseEnd =
    !endDisabled && Boolean(sheet && sheet.isActiveTurn && sheet.actionsRemaining <= 0)

  const handleEquipClick = (item: EquippedItemView | null) => {
    if (!sheet || !item) return
    if (onSelectItem) {
      onSelectItem(sheet.characterId, item)
    } else if (equipBtn?.enabled) {
      onIntent({ type: 'equip', characterId: sheet.characterId, itemInstanceId: item.instanceId })
    }
  }

  return (
    <nav
      className={className ? `${styles.dock} ${className}` : styles.dock}
      aria-label="Barra tática do sobrevivente"
    >
      {/* Floating Backpack Popover (BG3 style above the Backpack button) */}
      {isBackpackOpen && sheet ? (
        <div className={styles.backpackAnchor}>
          <OrnatePopover
            title="MOCHILA"
            badge={`${backpackUsed} / ${backpackMax}`}
            variant="bronze"
            className={styles.backpackPopover}
          >
            <div className={styles.backpackGrid}>
              {backpackSlots.map(slot => {
                const item = slot.item
                if (!item) {
                  return (
                    <div key={`empty-${slot.slotIndex}`} className={styles.backpackEmptySlot}>
                      Vazio
                    </div>
                  )
                }
                return (
                  <button
                    key={item.instanceId}
                    type="button"
                    className={styles.backpackItemBtn}
                    onClick={() => handleEquipClick(item)}
                    title={`${item.name} — clique para equipar`}
                  >
                    <span className={styles.backpackArt}>
                      <EquipmentCardArt item={item} />
                    </span>
                    <span className={styles.backpackItemName}>{item.name}</span>
                  </button>
                )
              })}
            </div>
          </OrnatePopover>
        </div>
      ) : null}

      <OrnateFrame variant="bronze" padding="sm" className={styles.hotbarFrame}>
        {/* Left: Left Hand, Right Hand, Body Armor */}
        <div className={styles.equipGroup} aria-label="Equipamentos ativos">
          {[
            { key: 'left', label: 'MÃO ESQ.', item: leftHand, emptyIcon: <Swords size={18} /> },
            { key: 'right', label: 'MÃO DIR.', item: rightHand, emptyIcon: <Shield size={18} /> },
            { key: 'armor', label: 'ARMADURA', item: bodyArmor, emptyIcon: <Shield size={18} /> },
          ].map(slot => (
            <button
              key={slot.key}
              type="button"
              className={`${styles.equipSlot} ${slot.item ? styles.equipSlotFilled : ''}`}
              disabled={!slot.item || !sheet?.isActiveTurn}
              onClick={() => handleEquipClick(slot.item)}
              title={
                slot.item
                  ? `${slot.label}: ${slot.item.name} (${formatCompactStats(slot.item)}) — clique para guardar na mochila`
                  : `${slot.label}: vazio`
              }
            >
              <span className={styles.slotEyebrow}>{slot.label}</span>
              <span className={styles.equipArtWrap}>
                {slot.item ? (
                  <EquipmentCardArt item={slot.item} />
                ) : (
                  <span className={styles.equipEmptyIcon} aria-hidden="true">
                    {slot.emptyIcon}
                  </span>
                )}
              </span>
              <span className={styles.equipName}>
                {slot.item ? slot.item.name : 'Vazio'}
              </span>
              <span className={styles.equipStats}>
                {slot.item ? formatCompactStats(slot.item) : '—'}
              </span>
            </button>
          ))}
        </div>

        {/* Center: 4-Color Danger/XP Track + Action Buttons */}
        <div className={styles.centerColumn}>
          <div className={styles.xpTrackWrap}>
            <DangerTrackBar xp={sheet?.xp ?? 0} />
          </div>

          <div className={styles.actionsRow}>
            {actionSlots.map(slot => {
              const disabled = !slot.btn?.enabled || pendingAction !== null
              return (
                <button
                  key={slot.id}
                  type="button"
                  className={`${styles.actionTile} ${slot.highlight && !disabled ? styles.actionTilePrimary : ''}`}
                  disabled={disabled}
                  aria-disabled={disabled}
                  aria-keyshortcuts={slot.shortcut}
                  title={`${slot.label} [${slot.shortcut}] — ${slot.btn?.disabledReason ?? 'Executar ação (1 PA)'}`}
                  onClick={() => trigger(slot.btn?.kind, slot.btn?.enabled)}
                >
                  <kbd className={styles.keyBadge} aria-hidden="true">
                    {slot.shortcut}
                  </kbd>
                  <span className={styles.actionIcon}>{slot.icon}</span>
                  <span className={styles.actionLabel}>{slot.label}</span>
                </button>
              )
            })}

            <button
              type="button"
              className={`${styles.actionTile} ${isBackpackOpen ? styles.actionTileActive : ''}`}
              aria-expanded={isBackpackOpen}
              aria-label={`Abrir mochila (${backpackUsed}/${backpackMax})`}
              title={`Mochila (${backpackUsed}/${backpackMax}) — clique para abrir e equipar itens`}
              onClick={() => setIsBackpackOpen(prev => !prev)}
            >
              <kbd className={styles.keyBadge} aria-hidden="true">
                I
              </kbd>
              <span className={styles.actionIcon}>
                <Backpack size={19} aria-hidden="true" />
              </span>
              <span className={styles.actionLabel}>
                MOCHILA ({backpackUsed}/{backpackMax})
              </span>
            </button>
          </div>
        </div>

        {/* Right: Circular Golden End Turn Medallion */}
        <div className={styles.endTurnWrap}>
          <EndTurnButton
            label={isBusy('end_turn') ? 'AGUARDE' : 'ENCERRAR TURNO'}
            shortcutHint="Enter"
            disabled={endDisabled}
            pulse={shouldPulseEnd}
            onClick={() => trigger('end_turn', endTurnBtn?.enabled)}
          />
        </div>
      </OrnateFrame>
    </nav>
  )
}
