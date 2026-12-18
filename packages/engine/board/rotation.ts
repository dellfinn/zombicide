import type { Direction } from '../navigation/types.ts'
import type { CardinalEdge, QuarterTurn } from './types.ts'

const CARDINALS: readonly CardinalEdge[] = ['north', 'east', 'south', 'west']

export function rotateCardinal(
  edge: CardinalEdge,
  rotation: QuarterTurn,
): CardinalEdge {
  const steps = (rotation / 90) % 4
  const idx = CARDINALS.indexOf(edge)
  return CARDINALS[(idx + steps) % 4]
}

export function oppositeCardinal(edge: CardinalEdge): CardinalEdge {
  switch (edge) {
    case 'north':
      return 'south'
    case 'east':
      return 'west'
    case 'south':
      return 'north'
    case 'west':
      return 'east'
  }
}

export function rotateDirection(
  direction: Direction | undefined,
  rotation: QuarterTurn,
): Direction | undefined {
  if (!direction) return undefined
  if (
    direction === 'north' ||
    direction === 'east' ||
    direction === 'south' ||
    direction === 'west'
  ) {
    return rotateCardinal(direction, rotation)
  }
  return direction
}

/**
 * Rotaciona uma coordenada local (x, y) no sentido horário em uma grade gridSize × gridSize.
 */
export function rotateLocalCoord(
  x: number,
  y: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  const max = gridSize - 1
  switch (rotation) {
    case 0:
      return { x, y }
    case 90:
      return { x: max - y, y: x }
    case 180:
      return { x: max - x, y: max - y }
    case 270:
      return { x: y, y: max - x }
  }
}

/**
 * Com slots numerados no sentido horário ao redor de cada borda (0..gridSize-1),
 * dois conectores em peças vizinhas coincidem quando:
 *   edgeB === opposite(edgeA) e slotB === (gridSize - 1 - slotA).
 */
export function matchingOppositeSlot(slot: number, gridSize: number): number {
  return gridSize - 1 - slot
}
