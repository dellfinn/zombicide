import { useEffect } from 'react'
import {
  Backpack,
  CheckCircle2,
  DoorOpen,
  Flame,
  Search,
  Swords,
} from '../icons'
import { resolveActionShortcut } from './actionShortcuts'
import { createHudActionIntent, formatCharacterSheet, mapActionBarItems } from './formatters'
import styles from './ActionBar.module.css'
import type { ActionBarProps, HudActionKind } from './types'

export function ActionBar({
  sheet,
  onIntent,
  extraAvailability,
  pendingAction = null,
  className,
}: ActionBarProps) {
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

  // Smart card 3: prefers Farol (interact) when available, otherwise Porta (open_door)
  const mapCardBtn =
    interactBtn?.enabled ? interactBtn : (doorBtn ?? interactBtn)

  // Smart card 4: prefers Equipar when available, otherwise Trocar
  const itemCardBtn =
    equipBtn?.enabled ? equipBtn : (tradeBtn?.enabled ? tradeBtn : equipBtn)

  const formattedSheet = sheet ? formatCharacterSheet(sheet) : null
  const equippedWeaponName =
    formattedSheet?.handSlots[0]?.item?.name ??
    formattedSheet?.handSlots[1]?.item?.name ??
    'Atacar'

  const trigger = (kind: HudActionKind | undefined, enabled: boolean | undefined) => {
    if (!sheet || !kind || !enabled || pendingAction !== null) return
    onIntent(createHudActionIntent(kind, sheet.characterId))
  }

  // Atalhos de teclado: A (Atacar/Arma), B (Buscar), P (Porta), F (Farol), I (Inventário), T (Trocar), M (Mover), Enter (Encerrar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!sheet || pendingAction !== null) return

      const target = e.target as HTMLElement | null
      const isDialogOpen =
        typeof document !== 'undefined' &&
        document.querySelector('[role="dialog"][aria-modal="true"]') !== null

      // Evita que Enter dispare encerrar turno quando o foco está em outro botão clicável
      if (
        e.key === 'Enter' &&
        target instanceof HTMLElement &&
        (target.tagName === 'BUTTON' || target.tagName === 'A')
      ) {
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

  const cards = [
    {
      id: 'attack',
      btn: attackBtn,
      shortcut: 'A',
      cost: '1 PA · Ataque',
      title: isBusy('attack') ? 'Enviando...' : equippedWeaponName,
      subtitle: attackBtn?.enabled
        ? 'Atacar zumbi ao alcance'
        : (attackBtn?.disabledReason ?? 'Sem alvo no alcance'),
      icon: <Swords size={13} aria-hidden="true" />,
      variant: styles.cardCombat,
      tilt: styles.tiltLeftOuter,
    },
    {
      id: 'search',
      btn: searchBtn,
      shortcut: 'B',
      cost: '1 PA · Zona',
      title: isBusy('search') ? 'Enviando...' : 'Buscar',
      subtitle: searchBtn?.enabled
        ? 'Puxar carta de equipamento'
        : (searchBtn?.disabledReason ?? 'Indisponível nesta zona'),
      icon: <Search size={13} aria-hidden="true" />,
      variant: styles.cardNeutral,
      tilt: styles.tiltLeftInner,
    },
    {
      id: 'map',
      btn: mapCardBtn,
      shortcut: interactBtn?.enabled ? 'F' : doorBtn?.enabled ? 'P' : 'P / F',
      cost: interactBtn?.enabled ? '1 PA · Farol' : '1 PA · Mapa',
      title: isBusy(mapCardBtn?.kind)
        ? 'Enviando...'
        : interactBtn?.enabled
          ? 'Acender Farol'
          : 'Porta / Farol',
      subtitle: mapCardBtn?.enabled
        ? interactBtn?.enabled
          ? 'Ativar objetivo na zona'
          : 'Abrir porta adjacente'
        : (mapCardBtn?.disabledReason ?? 'Sem porta ou farol próximo'),
      icon: interactBtn?.enabled ? (
        <Flame size={13} aria-hidden="true" />
      ) : (
        <DoorOpen size={13} aria-hidden="true" />
      ),
      variant: styles.cardNeutral,
      tilt: styles.tiltRightInner,
    },
    {
      id: 'items',
      btn: itemCardBtn,
      shortcut: 'I',
      cost: '1 PA · Itens',
      title: isBusy(itemCardBtn?.kind) ? 'Enviando...' : 'Inventário',
      subtitle: itemCardBtn?.enabled
        ? 'Equipar ou trocar itens'
        : (itemCardBtn?.disabledReason ?? 'Mochila vazia'),
      icon: <Backpack size={13} aria-hidden="true" />,
      variant: styles.cardNeutral,
      tilt: styles.tiltRightOuter,
    },
  ]

  const endDisabled = !endTurnBtn?.enabled || pendingAction !== null

  return (
    <nav
      className={className ? `${styles.dock} ${className}` : styles.dock}
      aria-label="Ações do turno em cartas"
    >
      <div className={styles.cardFan}>
        {cards.map(card => {
          const disabled = !card.btn?.enabled || pendingAction !== null
          return (
            <button
              key={card.id}
              type="button"
              className={`${styles.playCard} ${card.variant} ${card.tilt}`}
              disabled={disabled}
              aria-disabled={disabled}
              aria-keyshortcuts={card.shortcut}
              title={`${card.title} [${card.shortcut}] — ${card.subtitle}`}
              onClick={() => trigger(card.btn?.kind, card.btn?.enabled)}
            >
              <span className={styles.cardHeaderRow}>
                <span className={styles.costPill}>{card.cost}</span>
                <kbd className={styles.shortcutBadge} aria-hidden="true">
                  {card.shortcut}
                </kbd>
              </span>
              <span className={styles.cardTitle}>
                {card.icon}
                <span className={styles.cardTitleText}>{card.title}</span>
              </span>
              <span className={styles.cardSub}>{card.subtitle}</span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        className={styles.endTurnBtn}
        disabled={endDisabled}
        aria-disabled={endDisabled}
        aria-keyshortcuts="Enter"
        title={endTurnBtn?.disabledReason ?? 'Encerrar turno (Enter)'}
        onClick={() => trigger('end_turn', endTurnBtn?.enabled)}
      >
        <CheckCircle2 size={15} aria-hidden="true" />
        <span>{isBusy('end_turn') ? 'Encerrando...' : 'Encerrar'}</span>
        <kbd className={styles.endShortcutBadge} aria-hidden="true">
          Enter
        </kbd>
      </button>
    </nav>
  )
}
