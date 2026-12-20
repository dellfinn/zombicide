import {
  ArmorRollOverlay,
  ExtraActivationBanner,
  NecromancerSpawnOverlay,
  SpawnCardOverlay,
} from '../ui'
import type { RoundPresentationItem } from './roundPresentationQueue'

export {
  buildRoundPresentationQueue,
  type BuildPresentationInput,
  type PresentationSpawnCardData,
  type RoundPresentationItem,
} from './roundPresentationQueue'

export interface RoundEventPresentationProps {
  readonly queue: readonly RoundPresentationItem[]
  readonly onAdvance: () => void
  readonly onDismissAll: () => void
}

export function RoundEventPresentation({
  queue,
  onAdvance,
  onDismissAll,
}: RoundEventPresentationProps) {
  const current = queue[0]
  if (!current) return null

  const remaining = queue.length - 1

  return (
    <div
      role="region"
      aria-label="Apresentação de evento da Fase dos Zumbis"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 19000000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        background: 'rgba(6, 5, 4, 0.42)',
        backdropFilter: 'blur(2px)',
        pointerEvents: 'auto',
      }}
    >
      {current.kind === 'armor_roll' ? (
        <ArmorRollOverlay
          survivorName={current.survivorName}
          armorTarget={current.armorTarget}
          rolls={current.rolls}
          onAccept={onAdvance}
        />
      ) : current.kind === 'spawn_card' ? (
        <SpawnCardOverlay
          activeLevel={current.activeLevel}
          zoneLabel={current.zoneLabel}
          cards={current.cards}
          multiplier={current.multiplier}
          onContinue={onAdvance}
        />
      ) : current.kind === 'necromancer' ? (
        <NecromancerSpawnOverlay
          zoneLabel={current.zoneLabel}
          bonusEscortText={current.bonusEscortText}
          activeNecromancersCount={current.activeNecromancersCount}
          onConfirm={onAdvance}
        />
      ) : (
        <ExtraActivationBanner
          zombieTypeLabel={current.zombieTypeLabel}
          reason={current.reason}
          onDismiss={onAdvance}
        />
      )}

      {remaining > 0 ? (
        <button
          type="button"
          onClick={onDismissAll}
          style={{
            border: '1px solid rgba(212, 168, 83, 0.4)',
            background: 'rgba(18, 14, 11, 0.88)',
            color: '#d9ccb6',
            borderRadius: 999,
            padding: '4px 12px',
            fontSize: 11,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Pular restantes (+{remaining})
        </button>
      ) : null}
    </div>
  )
}
