import { useState } from 'react'
import {
  ArrowLeftRight,
  Backpack,
  CheckCircle2,
  DoorOpen,
  Flame,
  Footprints,
  Info,
  Search,
  Swords,
} from 'lucide-react'
import { createHudActionIntent, mapActionBarItems } from './formatters'
import styles from './ActionBar.module.css'
import type { ActionBarProps, HudActionKind } from './types'

function ActionIcon({ kind }: { readonly kind: HudActionKind }) {
  switch (kind) {
    case 'move':
      return <Footprints size={15} aria-hidden="true" />
    case 'search':
      return <Search size={15} aria-hidden="true" />
    case 'equip':
      return <Backpack size={15} aria-hidden="true" />
    case 'trade':
      return <ArrowLeftRight size={15} aria-hidden="true" />
    case 'attack':
      return <Swords size={15} aria-hidden="true" />
    case 'open_door':
      return <DoorOpen size={15} aria-hidden="true" />
    case 'interact':
      return <Flame size={15} aria-hidden="true" />
    case 'end_turn':
      return <CheckCircle2 size={15} aria-hidden="true" />
  }
}

export function ActionBar({
  sheet,
  onIntent,
  extraAvailability,
  pendingAction = null,
  className,
}: ActionBarProps) {
  const [focusedHint, setFocusedHint] = useState<string | null>(null)
  const buttons = mapActionBarItems(sheet, extraAvailability)

  const handleTrigger = (kind: HudActionKind, enabled: boolean) => {
    if (!sheet || !enabled || pendingAction !== null) return
    onIntent(createHudActionIntent(kind, sheet.characterId))
  }

  return (
    <nav
      className={className ? `${styles.container} ${className}` : styles.container}
      aria-label="Barra de ações do turno"
    >
      <div className={styles.grid}>
        {buttons.map(btn => {
          const isBusy = pendingAction === btn.kind
          const isDisabled = !btn.enabled || pendingAction !== null
          const buttonClasses = [
            styles.button,
            btn.isPrimary ? styles.primary : '',
            btn.isDestructive ? styles.endTurn : '',
          ]
            .filter(Boolean)
            .join(' ')

          const hint = btn.enabled
            ? `${btn.label} (${btn.shortcut})`
            : (btn.disabledReason ?? 'Ação indisponível.')

          return (
            <button
              key={btn.kind}
              type="button"
              className={buttonClasses}
              disabled={isDisabled}
              aria-disabled={isDisabled}
              aria-label={
                btn.enabled
                  ? btn.label
                  : `${btn.label} — indisponível: ${btn.disabledReason ?? 'ação bloqueada'}`
              }
              title={hint}
              onMouseEnter={() => setFocusedHint(hint)}
              onMouseLeave={() => setFocusedHint(null)}
              onFocus={() => setFocusedHint(hint)}
              onBlur={() => setFocusedHint(null)}
              onClick={() => handleTrigger(btn.kind, btn.enabled)}
            >
              <ActionIcon kind={btn.kind} />
              <span className={styles.buttonLabel}>
                {isBusy ? 'Enviando...' : btn.shortLabel}
              </span>
              <span className={styles.shortcut} aria-hidden="true">
                {btn.shortcut}
              </span>
            </button>
          )
        })}
      </div>

      <div className={styles.reasonBar} role="status" aria-live="polite">
        <Info size={13} color="#e6be79" aria-hidden="true" />
        <span className={focusedHint ? undefined : styles.reasonMuted}>
          {focusedHint ??
            (sheet
              ? sheet.isActiveTurn
                ? `${sheet.name}: ${sheet.actionsRemaining} ações disponíveis. Escolha uma intenção para enviar ao servidor.`
                : `Aguardando o turno de ${sheet.name}.`
              : 'Selecione um sobrevivente para consultar as ações disponíveis.')}
        </span>
      </div>
    </nav>
  )
}
