import type {
  BoardTileData,
  PlacedTile,
  QuarterTurn,
  ReferenceFaceMetadata,
  TileDefinition,
} from './types'

const DEFAULT_FIXTURE_TILE_SIZE = 5

/**
 * Catálogo fiel às imagens realmente presentes em `references/map/README.md`.
 * Faces parciais preservam proporção original (349×282); faces sem arquivo ficam como `missing`.
 */
export const REFERENCE_FACES_METADATA: Readonly<Record<string, ReferenceFaceMetadata>> = {
  '1R': {
    face: '1R',
    status: 'complete',
    naturalWidth: 1200,
    naturalHeight: 1200,
    sourceFile: '1R_BP.webp',
    notes: 'Oficina de madeira acima à esquerda, rua transversal, barricada e dois cômodos embaixo à direita.',
  },
  '1V': {
    face: '1V',
    status: 'partial',
    naturalWidth: 349,
    naturalHeight: 282,
    sourceFile: 'BP-tile-1V-349x282.webp',
    notes: 'Recorte parcial com salão à direita; manter proporção original sem completar a faixa ausente.',
  },
  '2R': {
    face: '2R',
    status: 'partial',
    naturalWidth: 349,
    naturalHeight: 282,
    sourceFile: 'BP-tile-2R-349x282.webp',
    notes: 'Recorte parcial com rua central e interiores nas laterais; falta a parte inferior.',
  },
  '3R': {
    face: '3R',
    status: 'complete',
    naturalWidth: 500,
    naturalHeight: 500,
    sourceFile: '85f8061d5d22f9ce47e444469fb684d4.jpg',
    notes: 'Rua vertical, tapetes e cama à esquerda, piso danificado à direita.',
  },
  '5R': {
    face: '5R',
    status: 'complete',
    naturalWidth: 500,
    naturalHeight: 500,
    sourceFile: '5e5e1380faa77fd9c7ccda74223a91ff.jpg',
    notes: 'Rua em T com saída inferior, correntes no alto e dois cômodos nos cantos inferiores.',
  },
  '6R': {
    face: '6R',
    status: 'partial',
    naturalWidth: 349,
    naturalHeight: 282,
    sourceFile: 'BP-tile-6R-349x282.webp',
    notes: 'Recorte parcial com cômodo central; manter proporção original.',
  },
}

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
