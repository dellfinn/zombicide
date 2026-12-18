import type {
  CardinalEdge,
  TileDefinition,
  TileEdgeConnector,
  TileInternalConnection,
  TileInternalZone,
} from '../board/types.ts'
import type { ZoneCategory } from '../navigation/types.ts'

type LocalZoneId = 'nw' | 'ne' | 'sw' | 'se'
type InternalLinkKind = 'open' | 'door' | 'wall'

interface InternalLinkSpec {
  readonly kind: InternalLinkKind
  readonly doorLocalId?: string
}

interface SquareTileBlueprint {
  readonly face: string
  readonly categories: Readonly<Record<LocalZoneId, ZoneCategory>>
  readonly links: {
    readonly nwToNe: InternalLinkSpec
    readonly swToSe: InternalLinkSpec
    readonly nwToSw: InternalLinkSpec
    readonly neToSe: InternalLinkSpec
  }
  /**
   * Define passagem em cada um dos 8 slots de borda (sentido horário em grade 2×2):
   * - north: [slot0=nw, slot1=ne]
   * - east:  [slot0=ne, slot1=se]
   * - south: [slot0=se, slot1=sw]
   * - west:  [slot0=sw, slot1=nw]
   */
  readonly edges: Readonly<Record<CardinalEdge, readonly ['open' | 'wall', 'open' | 'wall']>>
}

const EDGE_SLOT_ZONES: Readonly<Record<CardinalEdge, readonly [LocalZoneId, LocalZoneId]>> = {
  north: ['nw', 'ne'],
  east: ['ne', 'se'],
  south: ['se', 'sw'],
  west: ['sw', 'nw'],
}

function makeInternalConnection(
  localId: string,
  fromLocalZoneId: LocalZoneId,
  toLocalZoneId: LocalZoneId,
  direction: 'east' | 'south',
  spec: InternalLinkSpec,
): TileInternalConnection {
  if (spec.kind === 'open') {
    return {
      localId,
      fromLocalZoneId,
      toLocalZoneId,
      kind: 'open',
      passage: 'open',
      visibility: 'clear',
      direction,
    }
  }
  if (spec.kind === 'door') {
    return {
      localId,
      fromLocalZoneId,
      toLocalZoneId,
      kind: 'door',
      passage: 'blocked',
      visibility: 'blocked',
      doorLocalId: spec.doorLocalId ?? `door-${localId}`,
      doorInitialState: 'closed',
      direction,
    }
  }
  return {
    localId,
    fromLocalZoneId,
    toLocalZoneId,
    kind: 'wall',
    passage: 'blocked',
    visibility: 'blocked',
    direction,
  }
}

function buildSquareTile(blueprint: SquareTileBlueprint): TileDefinition {
  const zones: readonly TileInternalZone[] = [
    { localId: 'nw', category: blueprint.categories.nw, x: 0, y: 0 },
    { localId: 'ne', category: blueprint.categories.ne, x: 1, y: 0 },
    { localId: 'sw', category: blueprint.categories.sw, x: 0, y: 1 },
    { localId: 'se', category: blueprint.categories.se, x: 1, y: 1 },
  ]

  const connections: readonly TileInternalConnection[] = [
    makeInternalConnection('nw-ne', 'nw', 'ne', 'east', blueprint.links.nwToNe),
    makeInternalConnection('sw-se', 'sw', 'se', 'east', blueprint.links.swToSe),
    makeInternalConnection('nw-sw', 'nw', 'sw', 'south', blueprint.links.nwToSw),
    makeInternalConnection('ne-se', 'ne', 'se', 'south', blueprint.links.neToSe),
  ]

  const edgeConnectors: TileEdgeConnector[] = []
  const cardinals: readonly CardinalEdge[] = ['north', 'east', 'south', 'west']

  for (const edge of cardinals) {
    const [z0, z1] = EDGE_SLOT_ZONES[edge]
    const [p0, p1] = blueprint.edges[edge]
    const slotPairs: readonly (readonly [0 | 1, LocalZoneId, 'open' | 'wall'])[] = [
      [0, z0, p0],
      [1, z1, p1],
    ]
    for (const [slot, localZoneId, kind] of slotPairs) {
      edgeConnectors.push({
        localZoneId,
        edge,
        slot,
        kind,
        passage: kind === 'open' ? 'open' : 'blocked',
        visibility: kind === 'open' ? 'clear' : 'blocked',
      })
    }
  }

  return {
    id: `tile-${blueprint.face}`,
    face: blueprint.face,
    gridSize: 2,
    zones,
    connections,
    edgeConnectors,
  }
}

const BLUEPRINTS: readonly SquareTileBlueprint[] = [
  {
    face: '1R',
    categories: { nw: 'street', ne: 'building', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'wall' },
    },
    edges: {
      north: ['open', 'wall'],
      east: ['wall', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '1V',
    categories: { nw: 'building', ne: 'street', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'wall' },
      neToSe: { kind: 'open' },
    },
    edges: {
      north: ['wall', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'wall'],
    },
  },
  {
    face: '2R',
    categories: { nw: 'street', ne: 'exit', sw: 'street', se: 'building' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'wall' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'wall'],
      south: ['wall', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '3R',
    categories: { nw: 'street', ne: 'exit', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'door', doorLocalId: 'd1' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '3V',
    categories: { nw: 'street', ne: 'street', sw: 'building', se: 'street' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'wall' },
      neToSe: { kind: 'open' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'wall'],
      west: ['wall', 'open'],
    },
  },
  {
    face: '4V',
    categories: { nw: 'street', ne: 'building', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'wall' },
    },
    edges: {
      north: ['open', 'wall'],
      east: ['wall', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '5R',
    categories: { nw: 'street', ne: 'street', sw: 'street', se: 'building' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'wall' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'wall'],
      south: ['wall', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '6R',
    categories: { nw: 'street', ne: 'street', sw: 'building', se: 'street' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'wall' },
      neToSe: { kind: 'open' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'wall'],
      west: ['wall', 'open'],
    },
  },
  {
    face: '7V',
    categories: { nw: 'street', ne: 'building', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'wall' },
    },
    edges: {
      north: ['open', 'wall'],
      east: ['wall', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '8R',
    categories: { nw: 'street', ne: 'street', sw: 'street', se: 'exit' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'door', doorLocalId: 'd1' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '8V',
    categories: { nw: 'street', ne: 'street', sw: 'street', se: 'building' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'wall' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'wall'],
      south: ['wall', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '9R',
    categories: { nw: 'building', ne: 'exit', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'door', doorLocalId: 'd2' },
      neToSe: { kind: 'open' },
    },
    edges: {
      north: ['wall', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'wall'],
    },
  },
  {
    face: '9V',
    categories: { nw: 'street', ne: 'street', sw: 'street', se: 'building' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'door', doorLocalId: 'd2' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'wall'],
      south: ['wall', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '2V',
    categories: { nw: 'street', ne: 'street', sw: 'building', se: 'street' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'door', doorLocalId: 'd2' },
      neToSe: { kind: 'open' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '4R',
    categories: { nw: 'street', ne: 'building', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'door', doorLocalId: 'd2' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '5V',
    categories: { nw: 'street', ne: 'exit', sw: 'street', se: 'building' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'door', doorLocalId: 'd2' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '6V',
    categories: { nw: 'street', ne: 'street', sw: 'building', se: 'street' },
    links: {
      nwToNe: { kind: 'open' },
      swToSe: { kind: 'door', doorLocalId: 'd1' },
      nwToSw: { kind: 'door', doorLocalId: 'd2' },
      neToSe: { kind: 'open' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
  {
    face: '7R',
    categories: { nw: 'street', ne: 'building', sw: 'street', se: 'street' },
    links: {
      nwToNe: { kind: 'door', doorLocalId: 'd1' },
      swToSe: { kind: 'open' },
      nwToSw: { kind: 'open' },
      neToSe: { kind: 'door', doorLocalId: 'd2' },
    },
    edges: {
      north: ['open', 'open'],
      east: ['open', 'open'],
      south: ['open', 'open'],
      west: ['open', 'open'],
    },
  },
]

const tileRecord: Record<string, TileDefinition> = {}
for (const bp of BLUEPRINTS) {
  const def = buildSquareTile(bp)
  tileRecord[def.id] = def
}

/**
 * Catálogo imutável de definições modulares das 18 faces oficiais (1R–9V) utilizadas nos cenários 0–10.
 */
export const TILE_DEFINITIONS: Readonly<Record<string, TileDefinition>> = tileRecord
