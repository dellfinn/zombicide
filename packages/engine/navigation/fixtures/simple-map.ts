import type { GraphInput } from '../types.ts'

/**
 * Mapa sintético simples (3 zonas em 2 peças físicas):
 *   A --(livre)--> B --(portão fechado)--> C
 *   A --(parede)--> C
 *
 * A peça `tile-1` contém duas zonas (`A` e `B`) para validar que uma
 * peça física do tabuleiro pode conter múltiplas zonas.
 */
export function createSimpleMapInput(): GraphInput {
  return {
    zones: [
      { id: 'A', tileId: 'tile-1', category: 'street' },
      { id: 'B', tileId: 'tile-1', category: 'street' },
      { id: 'C', tileId: 'tile-2', category: 'building' },
    ],
    doors: [
      { id: 'door-bc', state: 'closed', zones: ['B', 'C'] },
    ],
    connections: [
      {
        id: 'conn-ab',
        from: 'A',
        to: 'B',
        kind: 'open',
        passage: 'open',
        visibility: 'clear',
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
        id: 'conn-ac',
        from: 'A',
        to: 'C',
        kind: 'wall',
        passage: 'blocked',
        visibility: 'blocked',
        bidirectional: true,
        direction: 'south',
      },
    ],
  }
}
