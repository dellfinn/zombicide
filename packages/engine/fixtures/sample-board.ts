import type { Board, Connection, Zone } from '../board/board.types.ts'
import { createBoard } from '../board/board.factory.ts'

/**
 * Cenário canônico de C06 (docs/colaboracao-c06.md):
 * - 3 zonas: A, B (na mesma peça física T1) e C (na peça física T2)
 * - A ↔ B: passagem livre
 * - B ↔ C: portão fechado
 * - A ↔ C: parede (bloqueia movimento e visão)
 */
export function createC06SampleBoard(): Board {
  return createBoard({
    id: 'board-c06-sample',
    tiles: [
      {
        id: 'tile-1',
        face: '1V',
        rotation: 0,
        coordinates: { x: 0, y: 0 },
        zoneIds: ['A', 'B'],
        connectors: [
          { id: 'conn-t1-east-b', edge: 'east', zoneId: 'B' },
          { id: 'conn-t1-south-a', edge: 'south', zoneId: 'A' },
        ],
      },
      {
        id: 'tile-2',
        face: '2V',
        rotation: 0,
        coordinates: { x: 1, y: 0 },
        zoneIds: ['C'],
        connectors: [
          { id: 'conn-t2-west-c', edge: 'west', zoneId: 'C' },
        ],
      },
    ],
    zones: [
      {
        id: 'A',
        type: 'street',
        tileId: 'tile-1',
        occupants: [],
        metadata: { label: 'Pátio A', lit: true },
      },
      {
        id: 'B',
        type: 'street',
        tileId: 'tile-1',
        occupants: [],
        metadata: { label: 'Ponte B', lit: true },
      },
      {
        id: 'C',
        type: 'building',
        tileId: 'tile-2',
        occupants: [],
        metadata: { label: 'Torre C', lit: false },
      },
    ],
    connections: [
      {
        id: 'c-ab',
        from: 'A',
        to: 'B',
        kind: 'open',
        direction: 'bidirectional',
      },
      {
        id: 'c-bc',
        from: 'B',
        to: 'C',
        kind: 'door',
        direction: 'bidirectional',
        obstacleId: 'obs-door-bc',
      },
      {
        id: 'c-ac',
        from: 'A',
        to: 'C',
        kind: 'wall',
        direction: 'bidirectional',
        obstacleId: 'obs-wall-ac',
      },
    ],
    obstacles: [
      {
        id: 'obs-door-bc',
        kind: 'door',
        connectionId: 'c-bc',
        state: 'closed',
        blocksMovement: true,
        blocksSight: true,
      },
      {
        id: 'obs-wall-ac',
        kind: 'wall',
        connectionId: 'c-ac',
        state: 'intact',
        blocksMovement: true,
        blocksSight: true,
      },
    ],
  })
}

/**
 * Tabuleiro padrão 3x3 (zonas z0..z8) compatível com a grade inicial de 9 zonas do motor.
 */
export function createDefaultGameBoard(): Board {
  const zones: Zone[] = Array.from({ length: 9 }, (_, index) => ({
    id: `z${index}`,
    type: index === 0 || index === 2 || index === 6 || index === 8 ? 'spawn' : 'street',
    tileId: 'tile-default',
    occupants: [],
    metadata: { label: `Zona ${index}`, lit: index === 4 },
  }))

  const connections: Connection[] = []
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const current = row * 3 + col
      if (col < 2) {
        const right = current + 1
        connections.push({
          id: `c-z${current}-z${right}`,
          from: `z${current}`,
          to: `z${right}`,
          kind: 'open',
          direction: 'bidirectional',
        })
      }
      if (row < 2) {
        const down = current + 3
        connections.push({
          id: `c-z${current}-z${down}`,
          from: `z${current}`,
          to: `z${down}`,
          kind: 'open',
          direction: 'bidirectional',
        })
      }
    }
  }

  return createBoard({
    id: 'board-default-3x3',
    tiles: [
      {
        id: 'tile-default',
        face: 'default-3x3',
        rotation: 0,
        coordinates: { x: 0, y: 0 },
        zoneIds: zones.map(zone => zone.id),
        connectors: [],
      },
    ],
    zones,
    connections,
    obstacles: [],
  })
}
