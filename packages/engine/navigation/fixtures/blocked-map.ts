import type { GraphInput } from '../types.ts'

/**
 * Mapa com bloqueios e zona isolada:
 *   A --(parede)--> B --(porta trancada)--> C
 *   D (isolada, sem conexões)
 *   E --(grade: passagem bloqueada, visibilidade livre)--> F
 */
export function createBlockedMapInput(): GraphInput {
  return {
    zones: [
      { id: 'A', tileId: 'tile-1', category: 'street' },
      { id: 'B', tileId: 'tile-1', category: 'corridor' },
      { id: 'C', tileId: 'tile-2', category: 'vault' },
      { id: 'D', tileId: 'tile-3', category: 'building' },
      { id: 'E', tileId: 'tile-4', category: 'street' },
      { id: 'F', tileId: 'tile-4', category: 'building' },
    ],
    doors: [
      { id: 'door-bc', state: 'locked', zones: ['B', 'C'] },
    ],
    connections: [
      {
        id: 'conn-ab',
        from: 'A',
        to: 'B',
        kind: 'wall',
        passage: 'blocked',
        visibility: 'blocked',
        bidirectional: true,
        direction: 'east',
      },
      {
        id: 'conn-bc',
        from: 'B',
        to: 'C',
        kind: 'door',
        passage: 'blocked',
        visibility: 'blocked',
        bidirectional: true,
        doorId: 'door-bc',
        direction: 'east',
      },
      {
        id: 'conn-ef',
        from: 'E',
        to: 'F',
        kind: 'custom',
        passage: 'blocked',
        visibility: 'clear',
        bidirectional: true,
        direction: 'east',
        metadata: { obstacle: 'iron-grate' },
      },
    ],
  }
}
