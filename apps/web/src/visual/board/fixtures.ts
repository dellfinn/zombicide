import { DEFAULT_TILE_SIZE } from '../boardScale.ts'
import type {
  BoardTileData,
  PlacedTile,
  QuarterTurn,
  ReferenceFaceMetadata,
  TileDefinition,
} from './types'

const DEFAULT_FIXTURE_TILE_SIZE = DEFAULT_TILE_SIZE

const ALL_OFFICIAL_FACES = [
  '1R', '1V', '2R', '2V', '3R', '3V',
  '4R', '4V', '5R', '5V', '6R', '6V',
  '7R', '7V', '8R', '8V', '9R', '9V',
] as const

/**
 * Catálogo fiel às 18 faces oficiais integrais (500×500) em `references/map/tiles/`.
 */
export const REFERENCE_FACES_METADATA: Readonly<Record<string, ReferenceFaceMetadata>> =
  Object.fromEntries(
    ALL_OFFICIAL_FACES.map(face => [
      face,
      {
        face,
        status: 'complete' as const,
        naturalWidth: 500,
        naturalHeight: 500,
        sourceFile: `tiles/BP-tile-${face}.webp`,
        notes: `Face oficial integral ${face} (500×500) em references/map/tiles/BP-tile-${face}.webp.`,
      },
    ]),
  )

/**
 * Converte `PlacedTile[]` + `TileDefinition` do motor (`packages/engine/board/`) em `BoardTileData[]`
 * pronto para o `BoardRenderer`.
 */
export function createBoardTilesFromPlacements(
  placements: readonly PlacedTile[],
  definitions: Readonly<Record<string, TileDefinition>>,
  textureByFace: Readonly<Record<string, string | null>> = {},
  options?: { readonly tileSize?: number },
): readonly BoardTileData[] {
  const tileSize = options?.tileSize ?? DEFAULT_FIXTURE_TILE_SIZE

  return placements.map(placed => {
    const def = definitions[placed.tileDefId]
    if (!def) {
      throw new Error(`Definição de peça não encontrada: "${placed.tileDefId}".`)
    }
    const textureRef = textureByFace[def.face] ?? null
    const meta = REFERENCE_FACES_METADATA[def.face]
    return {
      id: placed.tileInstanceId,
      face: def.face,
      coord: { col: placed.col, row: placed.row },
      orientation: placed.rotation,
      textureRef,
      size: tileSize,
      loadingState: textureRef ? 'idle' : 'missing',
      gridSize: def.gridSize,
      isPartialReference: meta?.status === 'partial' && !textureRef?.startsWith('/__local-map-faces/'),
    }
  })
}

/**
 * Fixture de desenvolvimento 2×2 (offline-first).
 */
export function createBoardFixture2x2(
  textureByFace: Readonly<Record<string, string | null>> = {},
  tileSize: number = DEFAULT_FIXTURE_TILE_SIZE,
): readonly BoardTileData[] {
  const specs: readonly {
    readonly id: string
    readonly face: string
    readonly col: number
    readonly row: number
    readonly orientation: QuarterTurn
  }[] = [
    { id: 'tile-0-0', face: '1R', col: 0, row: 0, orientation: 0 },
    { id: 'tile-1-0', face: '3R', col: 1, row: 0, orientation: 90 },
    { id: 'tile-0-1', face: '5R', col: 0, row: 1, orientation: 180 },
    { id: 'tile-1-1', face: '2R', col: 1, row: 1, orientation: 270 },
  ]

  return specs.map(spec => {
    const textureRef = textureByFace[spec.face] ?? null
    const meta = REFERENCE_FACES_METADATA[spec.face]
    return {
      id: spec.id,
      face: spec.face,
      coord: { col: spec.col, row: spec.row },
      orientation: spec.orientation,
      textureRef,
      size: tileSize,
      loadingState: textureRef ? 'idle' : 'missing',
      gridSize: 3,
      isPartialReference: meta?.status === 'partial' && !textureRef?.startsWith('/__local-map-faces/'),
    }
  })
}

/**
 * Fixture 2×3 inspirada na Missão 4 ("Fome" — 8R, 3R, 6R, 2R, 5R, 1R),
 * mantendo 8R explícita como `missing` quando não fornecida pelo usuário.
 */
export function createBoardFixture2x3(
  textureByFace: Readonly<Record<string, string | null>> = {},
  tileSize: number = DEFAULT_FIXTURE_TILE_SIZE,
): readonly BoardTileData[] {
  const specs: readonly {
    readonly id: string
    readonly face: string
    readonly col: number
    readonly row: number
    readonly orientation: QuarterTurn
  }[] = [
    { id: 'm4-0', face: '8R', col: 0, row: 0, orientation: 0 },
    { id: 'm4-1', face: '3R', col: 1, row: 0, orientation: 0 },
    { id: 'm4-2', face: '6R', col: 0, row: 1, orientation: 0 },
    { id: 'm4-3', face: '2R', col: 1, row: 1, orientation: 0 },
    { id: 'm4-4', face: '5R', col: 0, row: 2, orientation: 180 },
    { id: 'm4-5', face: '1R', col: 1, row: 2, orientation: 0 },
  ]

  return specs.map(spec => {
    const textureRef = textureByFace[spec.face] ?? null
    const meta = REFERENCE_FACES_METADATA[spec.face]
    return {
      id: spec.id,
      face: spec.face,
      coord: { col: spec.col, row: spec.row },
      orientation: spec.orientation,
      textureRef,
      size: tileSize,
      loadingState: textureRef ? 'idle' : 'missing',
      gridSize: 3,
      isPartialReference: meta?.status === 'partial' && !textureRef?.startsWith('/__local-map-faces/'),
    }
  })
}

/**
 * Fixture 3×3 (9 peças) para validação de escala, centralização e cache compartilhado.
 */
export function createBoardFixture3x3(
  textureByFace: Readonly<Record<string, string | null>> = {},
  tileSize: number = DEFAULT_FIXTURE_TILE_SIZE,
): readonly BoardTileData[] {
  const faces = ['1R', '2R', '3R', '5R', '6R', '1V', '8R', '9R', '4V'] as const
  const rotations: readonly QuarterTurn[] = [0, 90, 180, 270, 0, 90, 180, 270, 0]

  return faces.map((face, index) => {
    const col = index % 3
    const row = Math.floor(index / 3)
    const textureRef = textureByFace[face] ?? null
    const meta = REFERENCE_FACES_METADATA[face]
    return {
      id: `tile-3x3-${col}-${row}`,
      face,
      coord: { col, row },
      orientation: rotations[index],
      textureRef,
      size: tileSize,
      loadingState: textureRef ? 'idle' : 'missing',
      gridSize: 3,
      isPartialReference: meta?.status === 'partial' && !textureRef?.startsWith('/__local-map-faces/'),
    }
  })
}
