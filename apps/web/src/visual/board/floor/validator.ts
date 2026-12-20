import type { AssembledBoardResult } from '../../../../../../packages/engine/board/types.ts'
import { DEFAULT_FLOOR_MANIFEST, getEligibleVariantsForCategory } from './catalog.ts'
import { makeOuterEdgeKey, normalizeFloorCategory } from './resolver.ts'
import {
  FLOOR_DECAL_MAX_OFFSET,
  FLOOR_DECAL_Y,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
  type BoardFloorPlan,
  type EdgeCardinalDirection,
  type FloorPlanValidationResult,
  type FloorPlanViolation,
  type FloorTextureManifest,
  type ZoneFloorSpec,
} from './types.ts'

const VALID_DOOR_TRANSITION_KINDS: ReadonlySet<string> = new Set([
  'door-threshold-step',
  'interior-door-threshold',
  'stairs-module',
])

const CARDINAL_OFFSETS: readonly {
  readonly direction: EdgeCardinalDirection
  readonly dx: number
  readonly dy: number
}[] = [
  { direction: 'north', dx: 0, dy: -1 },
  { direction: 'east', dx: 1, dy: 0 },
  { direction: 'south', dx: 0, dy: 1 },
  { direction: 'west', dx: -1, dy: 0 },
]

function coordKey(globalX: number, globalY: number): string {
  return `${globalX},${globalY}`
}

/**
 * Audita um `BoardFloorPlan` contra todas as invariantes arquiteturais,
 * de anti-repetição, coerência de cômodo, cobertura de portas, exclusão de
 * decalques e limites verticais do Contrato Compartilhado 3D.
 */
export function validateFloorPlan(
  plan: BoardFloorPlan,
  assembledBoard: AssembledBoardResult,
  manifest: FloorTextureManifest = DEFAULT_FLOOR_MANIFEST,
): FloorPlanValidationResult {
  const violations: FloorPlanViolation[] = []

  const variantById = new Map(manifest.variants.map(v => [v.id, v]))
  const decalById = new Map(manifest.decals.map(d => [d.id, d]))

  const zoneById = new Map<string, ZoneFloorSpec>()
  const zoneByCoord = new Map<string, ZoneFloorSpec>()
  const expectedZoneIds = new Set(Object.keys(assembledBoard.zonesLayout))

  // 1. Cobertura de zonas, cotas Y, variantes válidas e espelhamento
  for (const zone of plan.zones) {
    if (!expectedZoneIds.has(zone.zoneId)) {
      violations.push({
        code: 'EXTRA_ZONE',
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" presente no plano não existe em assembledBoard.zonesLayout.`,
      })
    }
    zoneById.set(zone.zoneId, zone)
    zoneByCoord.set(coordKey(zone.globalX, zone.globalY), zone)

    if (zone.surfaceY !== FLOOR_SURFACE_Y) {
      violations.push({
        code: 'INVALID_ZONE_SURFACE_Y',
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" possui surfaceY=${zone.surfaceY}; esperado ${FLOOR_SURFACE_Y}.`,
      })
    }

    const variant = variantById.get(zone.variantId)
    if (!variant) {
      violations.push({
        code: 'UNKNOWN_VARIANT_ID',
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" usa variantId desconhecido "${zone.variantId}".`,
      })
    } else {
      const eligiblePool = getEligibleVariantsForCategory(
        zone.category,
        manifest,
        zone.category === 'building' ? zone.materialFamily : undefined,
      )
      if (!eligiblePool.some(v => v.id === variant.id)) {
        violations.push({
          code: 'CATEGORY_VARIANT_MISMATCH',
          zoneId: zone.zoneId,
          message: `Variante "${variant.id}" não é elegível para categoria "${zone.category}" na zona "${zone.zoneId}".`,
        })
      }
      if (!variant.allowMirror && (zone.flipX || zone.flipY)) {
        violations.push({
          code: 'INVALID_MIRROR_FLAG',
          zoneId: zone.zoneId,
          message: `Zona "${zone.zoneId}" espelhou a variante "${variant.id}", que tem allowMirror=false.`,
        })
      }
    }
  }

  for (const expectedId of expectedZoneIds) {
    if (!zoneById.has(expectedId)) {
      violations.push({
        code: 'MISSING_ZONE',
        zoneId: expectedId,
        message: `Zona "${expectedId}" do tabuleiro montado está ausente no BoardFloorPlan.`,
      })
    }
  }

  // 2. Coerência de cômodos (roomGroupId + materialFamily em edifícios conectados por 'open')
  const roomFamilyMap = new Map<string, string>()
  for (const zone of plan.zones) {
    if (zone.roomGroupId !== null) {
      const existingFamily = roomFamilyMap.get(zone.roomGroupId)
      if (existingFamily === undefined) {
        roomFamilyMap.set(zone.roomGroupId, zone.materialFamily)
      } else if (existingFamily !== zone.materialFamily) {
        violations.push({
          code: 'ROOM_COHERENCE_MISMATCH',
          zoneId: zone.zoneId,
          message: `Cômodo "${zone.roomGroupId}" mistura famílias de material ("${existingFamily}" vs "${zone.materialFamily}").`,
        })
      }
    }
  }

  for (const conn of Object.values(assembledBoard.graph.connections)) {
    if (conn.kind !== 'open') continue
    const fromZone = zoneById.get(conn.from)
    const toZone = zoneById.get(conn.to)
    if (!fromZone || !toZone) continue
    if (fromZone.category !== 'building' || toZone.category !== 'building') continue

    if (
      fromZone.roomGroupId === null ||
      fromZone.roomGroupId !== toZone.roomGroupId ||
      fromZone.materialFamily !== toZone.materialFamily
    ) {
      violations.push({
        code: 'ROOM_COHERENCE_MISMATCH',
        zoneId: fromZone.zoneId,
        message: `Zonas internas abertas "${fromZone.zoneId}" e "${toZone.zoneId}" devem compartilhar roomGroupId e materialFamily.`,
      })
    }
  }

  // 3. Anti-repetição ortogonal quando o pool elegível tem >= 3 variantes
  for (const zone of plan.zones) {
    const eligiblePool = getEligibleVariantsForCategory(
      zone.category,
      manifest,
      zone.category === 'building' ? zone.materialFamily : undefined,
    )
    if (eligiblePool.length < 3) continue

    const west = zoneByCoord.get(coordKey(zone.globalX - 1, zone.globalY))
    const north = zoneByCoord.get(coordKey(zone.globalX, zone.globalY - 1))

    if (west && west.variantId === zone.variantId) {
      violations.push({
        code: 'ORTHOGONAL_VARIANT_REPETITION',
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" repete variante "${zone.variantId}" do vizinho oeste "${west.zoneId}" com pool de ${eligiblePool.length} opções.`,
      })
    }
    if (north && north.variantId === zone.variantId) {
      violations.push({
        code: 'ORTHOGONAL_VARIANT_REPETITION',
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" repete variante "${zone.variantId}" do vizinho norte "${north.zoneId}" com pool de ${eligiblePool.length} opções.`,
      })
    }
  }

  // 4. Transições: sem duplicatas por edgeKey, limites verticais < 0.02, cobertura de portas e bordas externas
  const seenEdgeKeys = new Set<string>()
  const transitionByDoorId = new Map<string, (typeof plan.transitions)[number]>()

  for (const transition of plan.transitions) {
    if (seenEdgeKeys.has(transition.edgeKey)) {
      violations.push({
        code: 'DUPLICATE_EDGE_KEY',
        edgeKey: transition.edgeKey,
        message: `Transição duplicada para edgeKey "${transition.edgeKey}".`,
      })
    }
    seenEdgeKeys.add(transition.edgeKey)

    if (
      !Number.isFinite(transition.maxElevationY) ||
      transition.maxElevationY < 0 ||
      transition.maxElevationY > FLOOR_TRANSITION_MAX_Y ||
      transition.maxElevationY >= FLOOR_NAVIGATION_OVERLAY_MIN_Y
    ) {
      violations.push({
        code: 'INVALID_TRANSITION_ELEVATION',
        edgeKey: transition.edgeKey,
        message: `Transição "${transition.edgeKey}" excede a cota vertical segura: maxElevationY=${transition.maxElevationY} (limite <= ${FLOOR_TRANSITION_MAX_Y} e < ${FLOOR_NAVIGATION_OVERLAY_MIN_Y}).`,
      })
    }

    if (transition.doorId) {
      transitionByDoorId.set(transition.doorId, transition)
      if (!VALID_DOOR_TRANSITION_KINDS.has(transition.kind)) {
        violations.push({
          code: 'INVALID_TRANSITION_KIND',
          edgeKey: transition.edgeKey,
          doorId: transition.doorId,
          message: `Transição com doorId "${transition.doorId}" usa kind incompatível "${transition.kind}".`,
        })
      }
    }
  }

  // Cobertura de bordas externas
  const layoutByCoord = new Map(
    Object.values(assembledBoard.zonesLayout).map(l => [coordKey(l.globalX, l.globalY), l]),
  )
  for (const layout of Object.values(assembledBoard.zonesLayout)) {
    for (const { direction, dx, dy } of CARDINAL_OFFSETS) {
      if (!layoutByCoord.has(coordKey(layout.globalX + dx, layout.globalY + dy))) {
        const expectedOuterKey = makeOuterEdgeKey(layout.zoneId, direction)
        if (!seenEdgeKeys.has(expectedOuterKey)) {
          violations.push({
            code: 'MISSING_OUTER_BORDER',
            zoneId: layout.zoneId,
            edgeKey: expectedOuterKey,
            message: `Borda externa "${expectedOuterKey}" não possui transição outer-bevel-border.`,
          })
        }
      }
    }
  }

  // 100% das portas de parede do motor devem ter transição + zona de exclusão (portas de Vault são alçapões off-board)
  const exclusionByDoorId = new Map(plan.doorExclusions.map(ex => [ex.doorId, ex]))
  for (const door of Object.values(assembledBoard.graph.doors)) {
    if (door.id.startsWith('vault-door-')) continue
    const doorTransition = transitionByDoorId.get(door.id)
    if (!doorTransition) {
      violations.push({
        code: 'MISSING_DOOR_TRANSITION',
        doorId: door.id,
        message: `Porta "${door.id}" não possui EdgeTransitionSpec correspondente no plano.`,
      })
    }
    const exclusion = exclusionByDoorId.get(door.id)
    if (!exclusion || exclusion.radiusZones <= 0) {
      violations.push({
        code: 'MISSING_DOOR_EXCLUSION',
        doorId: door.id,
        message: `Porta "${door.id}" não possui DoorExclusionZone válida no plano.`,
      })
    }
  }

  // 5. Decalques: cota estritamente 0.004, offsets [-0.35..0.35], categoria permitida e zero invasão de portas
  for (const decal of plan.decals) {
    if (
      decal.elevationY !== FLOOR_DECAL_Y ||
      decal.elevationY >= FLOOR_NAVIGATION_OVERLAY_MIN_Y
    ) {
      violations.push({
        code: 'INVALID_DECAL_ELEVATION',
        zoneId: decal.zoneId,
        decalId: decal.id,
        message: `Decalque "${decal.id}" possui elevationY=${decal.elevationY}; esperado exatamente ${FLOOR_DECAL_Y}.`,
      })
    }

    if (
      Math.abs(decal.offsetU) > FLOOR_DECAL_MAX_OFFSET + 1e-9 ||
      Math.abs(decal.offsetV) > FLOOR_DECAL_MAX_OFFSET + 1e-9
    ) {
      violations.push({
        code: 'INVALID_DECAL_OFFSET',
        zoneId: decal.zoneId,
        decalId: decal.id,
        message: `Decalque "${decal.id}" fora do intervalo [-${FLOOR_DECAL_MAX_OFFSET}, ${FLOOR_DECAL_MAX_OFFSET}]: (${decal.offsetU}, ${decal.offsetV}).`,
      })
    }

    const decalSpec = decalById.get(decal.decalId)
    const zone = zoneById.get(decal.zoneId)

    if (!decalSpec) {
      violations.push({
        code: 'UNKNOWN_DECAL_ID',
        zoneId: decal.zoneId,
        decalId: decal.id,
        message: `Decalque "${decal.id}" referencia decalId desconhecido "${decal.decalId}".`,
      })
    } else if (zone) {
      const normalizedCat = normalizeFloorCategory(zone.category)
      if (!decalSpec.allowedCategories.includes(normalizedCat)) {
        violations.push({
          code: 'DECAL_CATEGORY_MISMATCH',
          zoneId: zone.zoneId,
          decalId: decal.id,
          message: `Decalque "${decal.decalId}" não é permitido na categoria "${normalizedCat}" da zona "${zone.zoneId}".`,
        })
      }
    }

    if (zone) {
      const globalX = zone.globalX + decal.offsetU
      const globalY = zone.globalY + decal.offsetV
      for (const ex of plan.doorExclusions) {
        const dist = Math.hypot(globalX - ex.centerGlobalX, globalY - ex.centerGlobalY)
        if (dist <= ex.radiusZones) {
          violations.push({
            code: 'DECAL_IN_DOOR_EXCLUSION',
            zoneId: zone.zoneId,
            doorId: ex.doorId,
            decalId: decal.id,
            message: `Decalque "${decal.id}" invade a zona de exclusão da porta "${ex.doorId}" (distância ${dist.toFixed(3)} <= raio ${ex.radiusZones}).`,
          })
        }
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  }
}
