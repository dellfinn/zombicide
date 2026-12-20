import { Html } from '../HtmlOverlay'
import styles from './survivors.module.css'
import { useEffect, useMemo } from 'react'
import { DEFAULT_MINIATURE_BASE_RADIUS } from './constants'
import { createProceduralResourcePool } from './proceduralAssets'
import { ZoneCrowdBadge } from './SurvivorIndicators'
import { SurvivorMiniature } from './SurvivorMiniature'
import type {
  SurvivorGroupProps,
  SurvivorsLayerProps,
  SurvivorVisualEntry,
} from './types'
import { assignEntitiesToZoneSlots } from './zoneLayout'

/**
 * Agrupa e posiciona todos os sobreviventes de uma mesma zona sem sobreposição,
 * compartilhando um único pool de geometrias procedurais (com dispose no unmount)
 * e exibindo o badge de aglomeração quando aplicável (C02).
 */
export function SurvivorGroup({
  zoneBounds,
  survivors,
  baseRadius = DEFAULT_MINIATURE_BASE_RADIUS,
  layoutOptions,
  labelMode = 'always',
  reducedMotion = false,
  moveLerpSpeed = 10,
  showCrowdBadge = true,
  onSelect,
  onHoverChange,
  onInspectZoneCrowd,
  onModelStatusChange,
}: SurvivorGroupProps) {
  const pool = useMemo(
    () => createProceduralResourcePool(baseRadius),
    [baseRadius],
  )

  useEffect(() => {
    return () => {
      pool.dispose()
    }
  }, [pool])

  const entryById = useMemo(() => {
    const map = new Map<string, SurvivorVisualEntry>()
    for (const entry of survivors) {
      map.set(entry.state.entityId, entry)
    }
    return map
  }, [survivors])

  const layout = useMemo(() => {
    const ids = survivors.map((entry) => entry.state.entityId)
    return assignEntitiesToZoneSlots(ids, zoneBounds, baseRadius, layoutOptions)
  }, [survivors, zoneBounds, baseRadius, layoutOptions])

  if (survivors.length === 0) return null
  const groupedNames = labelMode === 'always' && survivors.length > 1

  return (
    <group name={`survivor-zone-group-${zoneBounds.zoneId}`}>
      {layout.assignments.map((slot) => {
        if (!slot.visible) return null
        const entry = entryById.get(slot.entityId)
        if (!entry) return null

        return (
          <SurvivorMiniature
            key={slot.entityId}
            state={entry.state}
            model={entry.model}
            position={slot.worldPosition}
            scale={slot.scaleFactor}
            labelMode={groupedNames ? 'none' : labelMode}
            reducedMotion={reducedMotion}
            moveLerpSpeed={moveLerpSpeed}
            resourcePool={pool}
            onSelect={onSelect}
            onHoverChange={onHoverChange}
            onModelStatusChange={onModelStatusChange}
          />
        )
      })}

      {groupedNames && (
        <Html
          position={[zoneBounds.center[0], 1.28, zoneBounds.center[2]]}
          zIndexRange={[15, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className={styles.partyNames}>
            {survivors.map(({ state }) => (
              <span key={state.entityId} data-turn={state.isActiveTurn} data-ko={state.health <= 0}>
                <i style={{ backgroundColor: state.playerColor }} />
                {state.name}{state.health <= 0 ? ' KO' : ''}
              </span>
            ))}
          </div>
        </Html>
      )}
      {showCrowdBadge && (!groupedNames || onInspectZoneCrowd) && (
        <ZoneCrowdBadge
          summary={layout.summary}
          anchorPosition={zoneBounds.center}
          onInspect={onInspectZoneCrowd}
        />
      )}
    </group>
  )
}

/**
 * Camada de conveniência para renderizar sobreviventes distribuídos em múltiplas zonas
 * do tabuleiro dentro do mesmo <Canvas> React Three Fiber.
 */
export function SurvivorsLayer({
  survivors,
  zoneBoundsById,
  contestedZoneIds,
  baseRadius = DEFAULT_MINIATURE_BASE_RADIUS,
  layoutOptions,
  labelMode = 'always',
  reducedMotion = false,
  moveLerpSpeed = 10,
  showCrowdBadge = true,
  onSelect,
  onHoverChange,
  onInspectZoneCrowd,
  onModelStatusChange,
}: SurvivorsLayerProps) {
  const groupedByZone = useMemo(() => {
    const groups = new Map<string, SurvivorVisualEntry[]>()
    for (const entry of survivors) {
      const zoneId = entry.state.zoneId
      if (!zoneBoundsById[zoneId]) continue
      const list = groups.get(zoneId)
      if (list) {
        list.push(entry)
      } else {
        groups.set(zoneId, [entry])
      }
    }
    return Array.from(groups.entries()).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )
  }, [survivors, zoneBoundsById])

  return (
    <group name="survivors-board-layer">
      {groupedByZone.map(([zoneId, entries]) => (
        <SurvivorGroup
          key={zoneId}
          zoneBounds={zoneBoundsById[zoneId]}
          survivors={entries}
          baseRadius={baseRadius}
          layoutOptions={
            contestedZoneIds?.has(zoneId)
              ? { ...layoutOptions, leaveRoomForEnemies: true }
              : layoutOptions
          }
          labelMode={labelMode}
          reducedMotion={reducedMotion}
          moveLerpSpeed={moveLerpSpeed}
          showCrowdBadge={showCrowdBadge}
          onSelect={onSelect}
          onHoverChange={onHoverChange}
          onInspectZoneCrowd={onInspectZoneCrowd}
          onModelStatusChange={onModelStatusChange}
        />
      ))}
    </group>
  )
}
