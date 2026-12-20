import { useEffect, useMemo } from 'react'
import { Html } from '../HtmlOverlay'
import { EnemyMiniature } from './EnemyMiniature'
import { createEnemyAssetCache } from './geometryCache'
import { computeEnemySlotOffsets } from './layout'
import styles from './EnemyCrowdBadge.module.css'
import type {
  EnemyDefinitionLike,
  EnemyHoverIntent,
  EnemySelectIntent,
  EnemyVisualInstance,
  OccupiedSlot,
  ReservedZoneArea,
  ZoneWorldBounds,
} from './types'

export interface EnemyHordeGroupProps {
  readonly enemies: readonly EnemyVisualInstance[]
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>
  readonly definitions?: Readonly<Record<string, EnemyDefinitionLike>>
  readonly occupiedSlotsByZone?: Readonly<Record<string, readonly OccupiedSlot[]>>
  readonly reservedAreasByZone?: Readonly<Record<string, readonly ReservedZoneArea[]>>
  readonly targetedEnemyIds?: ReadonlySet<string> | readonly string[]
  readonly interactableEnemyIds?: ReadonlySet<string> | readonly string[]
  readonly hoveredEnemyId?: string | null
  readonly maxVisiblePerZone?: number
  readonly crowdThreshold?: number
  readonly showCrowdBadges?: boolean
  readonly onSelectEnemy?: (intent: EnemySelectIntent) => void
  readonly onHoverEnemy?: (intent: EnemyHoverIntent | null) => void
}

/**
 * Grupo R3F que renderiza a horda completa distribuída por zonas,
 * reutilizando um único cache de geometrias/materiais (com `dispose()` no unmount),
 * evitando sobreposição com sobreviventes e exibindo badges de aglomeração em zonas cheias.
 */
export function EnemyHordeGroup({
  enemies,
  zoneBoundsById,
  definitions,
  occupiedSlotsByZone,
  reservedAreasByZone,
  targetedEnemyIds,
  interactableEnemyIds,
  hoveredEnemyId = null,
  maxVisiblePerZone,
  crowdThreshold,
  showCrowdBadges = true,
  onSelectEnemy,
  onHoverEnemy,
}: EnemyHordeGroupProps) {
  const assetCache = useMemo(() => createEnemyAssetCache(), [])

  useEffect(() => {
    return () => {
      assetCache.dispose()
    }
  }, [assetCache])

  const targetSet = useMemo(() => {
    if (!targetedEnemyIds) return new Set<string>()
    return targetedEnemyIds instanceof Set
      ? targetedEnemyIds
      : new Set<string>(targetedEnemyIds)
  }, [targetedEnemyIds])

  const interactableSet = useMemo(() => {
    if (!interactableEnemyIds) return null
    return interactableEnemyIds instanceof Set
      ? interactableEnemyIds
      : new Set<string>(interactableEnemyIds)
  }, [interactableEnemyIds])

  const zoneLayouts = useMemo(() => {
    const enemiesByZone = new Map<string, EnemyVisualInstance[]>()

    for (const enemy of enemies) {
      // Mantém inimigos em transição de eliminação para tocar animação de saída
      const isEliminating =
        enemy.visualState === 'eliminated' ||
        enemy.transition?.state === 'eliminated'
      if (enemy.health <= 0 && !isEliminating) {
        continue
      }

      const list = enemiesByZone.get(enemy.zoneId)
      if (list) {
        list.push(enemy)
      } else {
        enemiesByZone.set(enemy.zoneId, [enemy])
      }
    }

    const results: Array<{
      readonly zoneId: string
      readonly enemiesById: ReadonlyMap<string, EnemyVisualInstance>
      readonly layout: ReturnType<typeof computeEnemySlotOffsets>
    }> = []

    const sortedZoneIds = [...enemiesByZone.keys()].sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0,
    )

    for (const zoneId of sortedZoneIds) {
      const bounds = zoneBoundsById[zoneId]
      if (!bounds) continue

      const zoneEnemies = enemiesByZone.get(zoneId) ?? []
      const enemiesById = new Map<string, EnemyVisualInstance>(
        zoneEnemies.map(item => [item.id, item]),
      )

      const layout = computeEnemySlotOffsets(bounds, zoneEnemies, {
        maxVisibleMiniatures: maxVisiblePerZone,
        crowdThreshold,
        occupiedSlots: occupiedSlotsByZone?.[zoneId],
        reservedAreas: reservedAreasByZone?.[zoneId],
        definitions,
      })

      results.push({ zoneId, enemiesById, layout })
    }

    return results
  }, [
    enemies,
    zoneBoundsById,
    occupiedSlotsByZone,
    reservedAreasByZone,
    definitions,
    maxVisiblePerZone,
    crowdThreshold,
  ])

  return (
    <group name="enemy-horde-group">
      {zoneLayouts.map(({ zoneId, enemiesById, layout }) => (
        <group key={zoneId} name={`enemy-zone-${zoneId}`}>
          {layout.placements.map(placement => {
            const rawEnemy = enemiesById.get(placement.enemyId)
            if (!rawEnemy) return null

            const enemyWithTarget: EnemyVisualInstance =
              targetSet.has(rawEnemy.id) && !rawEnemy.isTargeted
                ? { ...rawEnemy, isTargeted: true }
                : rawEnemy

            return (
              <EnemyMiniature
                key={placement.enemyId}
                enemy={enemyWithTarget}
                position={placement.worldPosition}
                facingRadians={
                  rawEnemy.facingRadians ??
                  (rawEnemy.facing === undefined
                    ? placement.facingRadians
                    : undefined)
                }
                assetCache={assetCache}
                isHovered={hoveredEnemyId === rawEnemy.id}
                isInteractable={interactableSet ? interactableSet.has(rawEnemy.id) : true}
                onSelectEnemy={onSelectEnemy}
                onHoverEnemy={onHoverEnemy}
              />
            )
          })}

          {showCrowdBadges && layout.showCrowdBadge && (
            <Html
              position={layout.badgeAnchor}
              center
              zIndexRange={[20, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div
                className={styles.badge}
                role="status"
                aria-label={`Horda na zona ${zoneId}: ${layout.crowdSummary.badgeLabel}`}
              >
                <div className={styles.header}>
                  <span>×{layout.crowdSummary.totalCount}</span>
                  {layout.hiddenEnemyIds.length > 0 && (
                    <span className={styles.overflowTag}>
                      +{layout.hiddenEnemyIds.length} agrupados
                    </span>
                  )}
                </div>
                <div className={styles.breakdown}>
                  {layout.crowdSummary.byType.map(entry => (
                    <span key={entry.typeId} className={styles.pill}>
                      <span
                        className={styles.swatch}
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.count} {entry.shortLabel}
                    </span>
                  ))}
                </div>
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  )
}
