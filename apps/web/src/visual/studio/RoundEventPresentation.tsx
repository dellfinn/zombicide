import { useEffect, useRef, useState } from 'react'
import {
  ArmorRollOverlay,
  ExtraActivationBanner,
  NecromancerSpawnOverlay,
  SpawnCardOverlay,
} from '../ui'
import type { RoundPresentationItem } from './roundPresentationQueue'

export {
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
  type BuildPresentationInput,
  type PresentationEnemyState,
  type PresentationSpawnCardData,
  type RoundPresentationItem,
  type ZombieMovementWave,
} from './roundPresentationQueue'

export interface RoundEventPresentationProps {
  readonly queue: readonly RoundPresentationItem[]
  readonly onAdvance: () => void
  readonly onDismissAll: () => void
  /** Deslocamento à direita (ex.: quando o drawer de Debug está aberto) */
  readonly rightOffsetPx?: number
  /** Avanço automático entre etapas sequenciais (padrão: true) */
  readonly autoAdvance?: boolean
}

const AUTO_ADVANCE_MS = {
  zombieAttack: 2400,
  movementFirstWave: 1750,
  movementRunnerWave: 1500,
  doubleOrigin: 2400,
  singleSpawn: 2800,
  doubleSpawn: 3600,
  necromancer: 3800,
} as const

export function RoundEventPresentation({
  queue,
  onAdvance,
  onDismissAll,
  rightOffsetPx = 28,
  autoAdvance = true,
}: RoundEventPresentationProps) {
  const current = queue[0]
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const onAdvanceRef = useRef(onAdvance)
  onAdvanceRef.current = onAdvance

  const isSideReveal = current?.kind === 'spawn_card' || current?.kind === 'necromancer'
  const isTopBanner = current?.kind === 'zombie_movement' || current?.kind === 'zombie_attack'

  const autoDelayMs = !current
    ? null
    : current.kind === 'zombie_attack'
      ? AUTO_ADVANCE_MS.zombieAttack
      : current.kind === 'zombie_movement'
        ? current.wave === 'runner_second_action'
          ? AUTO_ADVANCE_MS.movementRunnerWave
          : AUTO_ADVANCE_MS.movementFirstWave
        : current.kind === 'spawn_card'
          ? current.doubleSpawnStage === 'origin'
            ? AUTO_ADVANCE_MS.doubleOrigin
            : current.multiplier > 1
              ? AUTO_ADVANCE_MS.doubleSpawn
              : AUTO_ADVANCE_MS.singleSpawn
          : current.kind === 'necromancer'
            ? AUTO_ADVANCE_MS.necromancer
            : null

  useEffect(() => {
    setPaused(false)
  }, [current?.id])

  useEffect(() => {
    if (!autoAdvance || !autoDelayMs || paused || hovered) return
    const timer = window.setTimeout(() => {
      onAdvanceRef.current()
    }, autoDelayMs)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, autoDelayMs, paused, hovered, current?.id])

  if (!current) return null

  const remaining = queue.length - 1

  // Banner superior não-bloqueante para Ataques sem armadura e Movimentação da Horda
  if (isTopBanner) {
    const isAttack = current.kind === 'zombie_attack'
    const title = isAttack
      ? current.killed
        ? `ATAQUE LETAL · ${current.survivorName} caiu!`
        : `ATAQUE ZUMBI · ${current.survivorName}`
      : current.wave === 'runner_second_action'
        ? 'FASE DOS ZUMBIS · 2ª ação dos Corredores'
        : 'FASE DOS ZUMBIS · Horda avançando'

    const subtitle = isAttack
      ? `Zona ${current.zoneId} · ${current.attackCount} ataque${current.attackCount === 1 ? '' : 's'} · -${current.totalDamage} HP${current.armorIgnored ? ' (ignora armadura)' : ' (sem armadura)'} · HP restante: ${current.remainingHealth}`
      : `${current.moves.length} zumbi${current.moves.length === 1 ? '' : 's'} em movimento${current.waveTotal > 1 ? ` · Onda ${current.waveIndex}/${current.waveTotal}` : ''}`

    const accentColor = isAttack ? '#ef4444' : current.wave === 'runner_second_action' ? '#f59e0b' : '#d4a853'

    return (
      <div
        role="region"
        aria-label={title}
        style={{
          position: 'fixed',
          top: 94,
          left: 0,
          right: rightOffsetPx > 60 ? rightOffsetPx - 16 : 0,
          zIndex: 19000000,
          display: 'flex',
          justifyContent: 'center',
          padding: '0 16px',
          pointerEvents: 'none',
        }}
      >
        <div
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
            maxWidth: 'min(720px, calc(100vw - 32px))',
            padding: '10px 16px',
            borderRadius: 12,
            background: 'linear-gradient(180deg, rgba(18, 13, 11, 0.9), rgba(10, 8, 7, 0.94))',
            border: `1px solid ${isAttack ? 'rgba(239, 68, 68, 0.55)' : 'rgba(212, 168, 83, 0.45)'}`,
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.72)',
            backdropFilter: 'blur(6px)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              aria-hidden="true"
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: accentColor,
                boxShadow: `0 0 10px ${accentColor}`,
                flexShrink: 0,
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: isAttack ? '#fecaca' : '#f5d996',
                }}
              >
                {title}
              </span>
              <span
                style={{
                  fontSize: 11,
                  color: '#d8cbb8',
                }}
              >
                {subtitle}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            {autoAdvance ? (
              <button
                type="button"
                onClick={() => setPaused(prev => !prev)}
                style={{
                  border: '1px solid rgba(212, 168, 83, 0.35)',
                  background: paused ? 'rgba(212, 168, 83, 0.22)' : 'rgba(20, 16, 13, 0.85)',
                  color: paused ? '#fde68a' : '#cbbda6',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {paused ? 'Retomar' : hovered ? 'Pausado' : 'Pausar'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onAdvance}
              style={{
                border: '1px solid rgba(212, 168, 83, 0.55)',
                background: 'rgba(212, 168, 83, 0.18)',
                color: '#fef3c7',
                borderRadius: 999,
                padding: '4px 11px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Próximo
            </button>
            {remaining > 0 ? (
              <button
                type="button"
                onClick={onDismissAll}
                style={{
                  border: '1px solid rgba(212, 168, 83, 0.32)',
                  background: 'rgba(18, 14, 11, 0.85)',
                  color: '#cbbda6',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Pular (+{remaining})
              </button>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  // Revelação lateral à direita com o ponto de spawn centralizado e livre no tabuleiro 3D
  if (isSideReveal) {
    const stepLabel =
      current.spawnStepIndex && current.spawnStepTotal
        ? `SPAWN ${current.spawnStepIndex}/${current.spawnStepTotal}`
        : 'SPAWN DE ZUMBIS'
    const spawnedCount = current.revealedEnemyIds.length

    return (
      <div
        role="region"
        aria-label={`Revelação de ${stepLabel} — ${current.zoneLabel}`}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 19000000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingRight: rightOffsetPx,
          paddingLeft: 16,
          pointerEvents: 'none',
        }}
      >
        <div
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            maxWidth: 'calc(100vw - 32px)',
            padding: '12px 14px',
            borderRadius: 14,
            background: 'linear-gradient(180deg, rgba(16, 12, 10, 0.88), rgba(10, 8, 7, 0.92))',
            border: '1px solid rgba(212, 168, 83, 0.42)',
            boxShadow: '0 18px 46px rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(6px)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              width: '100%',
              paddingBottom: 6,
              borderBottom: '1px solid rgba(212, 168, 83, 0.22)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: '#ef4444',
                  boxShadow: '0 0 10px rgba(239, 68, 68, 0.9)',
                }}
              />
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#f5d996',
                }}
              >
                {stepLabel} · {current.zoneLabel}
              </span>
            </div>
            {spawnedCount > 0 ? (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(185, 28, 28, 0.32)',
                  border: '1px solid rgba(248, 113, 113, 0.5)',
                  color: '#fecaca',
                }}
              >
                +{spawnedCount} zumbi{spawnedCount === 1 ? '' : 's'}
              </span>
            ) : null}
          </div>

          {current.kind === 'spawn_card' ? (
            <SpawnCardOverlay
              activeLevel={current.activeLevel}
              zoneLabel={current.zoneLabel}
              cards={current.cards}
              multiplier={current.multiplier}
              doubleSpawnStage={current.doubleSpawnStage}
              onContinue={onAdvance}
            />
          ) : (
            <NecromancerSpawnOverlay
              zoneLabel={current.zoneLabel}
              bonusEscortText={current.bonusEscortText}
              activeNecromancersCount={current.activeNecromancersCount}
              onConfirm={onAdvance}
            />
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              flexWrap: 'wrap',
              width: '100%',
            }}
          >
            {autoAdvance ? (
              <button
                type="button"
                onClick={() => setPaused(prev => !prev)}
                style={{
                  border: '1px solid rgba(212, 168, 83, 0.35)',
                  background: paused ? 'rgba(212, 168, 83, 0.22)' : 'rgba(20, 16, 13, 0.85)',
                  color: paused ? '#fde68a' : '#cbbda6',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {paused ? 'Retomar auto' : hovered ? 'Pausado (hover)' : 'Pausar'}
              </button>
            ) : null}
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
        </div>
      </div>
    )
  }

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
