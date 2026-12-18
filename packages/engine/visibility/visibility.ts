import type { Board, ZoneId } from '../board/board.types.ts'
import { findZone } from '../board/board.factory.ts'
import { findReachableZones, findShortestPath } from '../graph/pathfinding.ts'

export interface VisibilityResult {
  readonly visible: boolean
  readonly distance: number
  readonly path: readonly ZoneId[]
}

export function hasLineOfSight(
  board: Board,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  maxRange?: number,
): boolean {
  return checkVisibility(board, fromZoneId, toZoneId, maxRange).visible
}

export function checkVisibility(
  board: Board,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  maxRange?: number,
): VisibilityResult {
  if (!findZone(board, fromZoneId) || !findZone(board, toZoneId)) {
    return { visible: false, distance: -1, path: [] }
  }

  const shortest = findShortestPath(board, fromZoneId, toZoneId, {
    mode: 'sight',
    includeBlocked: false,
  })

  if (!shortest.reachable) {
    return { visible: false, distance: -1, path: [] }
  }

  if (maxRange !== undefined && shortest.distance > maxRange) {
    return { visible: false, distance: shortest.distance, path: shortest.path }
  }

  return {
    visible: true,
    distance: shortest.distance,
    path: shortest.path,
  }
}

export function getVisibleZoneIds(
  board: Board,
  fromZoneId: ZoneId,
  maxRange = Number.POSITIVE_INFINITY,
): readonly ZoneId[] {
  if (!findZone(board, fromZoneId)) {
    return []
  }

  const reachable = findReachableZones(board, fromZoneId, maxRange, {
    mode: 'sight',
    includeBlocked: false,
  })

  return [fromZoneId, ...reachable.map(item => item.zoneId)]
}
