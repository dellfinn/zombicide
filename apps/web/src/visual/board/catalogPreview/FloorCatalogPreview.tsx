import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { assembleBoardGraph } from '../../../../../../packages/engine/board/assembler.ts'
import type {
  AssembledBoardResult,
  PlacedTile,
  TileDefinition,
} from '../../../../../../packages/engine/board/types.ts'
import { BoardRenderer } from '../BoardRenderer'
import {
  DEFAULT_FLOOR_MANIFEST,
  FLOOR_MANIFEST_PUBLIC_PATH,
  parseFloorManifest,
  resolveBoardFloorPlan,
  validateFloorPlan,
} from '../floor'
import type {
  BoardFloorPlan,
  FloorRenderMode,
  FloorTextureManifest,
} from '../floor'
import type { ModularTextureStateEvent } from '../modular'
import { DEFAULT_REFERENCE_TEXTURES } from '../referenceTextures'
import type {
  BoardBounds,
  BoardLightingPreset,
  BoardTileData,
  BoardTileLoadingChangeEvent,
} from '../types'

export type CatalogPreviewView = 'ortho' | 'iso'

export interface FloorCatalogMetrics {
  readonly ready: boolean
  readonly renderMode: FloorRenderMode
  readonly view: CatalogPreviewView
  readonly lighting: BoardLightingPreset
  readonly zoneCount: number
  readonly transitionCount: number
  readonly doorExclusionCount: number
  readonly decalCount: number
  readonly validationPassed: boolean
  readonly loadedTextures: number
  readonly failedTextures: number
}

declare global {
  interface Window {
    __FLOOR_CATALOG_METRICS__?: FloorCatalogMetrics
  }
}

interface CatalogQueryParams {
  readonly view: CatalogPreviewView
  readonly lighting: BoardLightingPreset
  readonly mode: FloorRenderMode
}

function parseQueryParams(): CatalogQueryParams {
  const params = new URLSearchParams(window.location.search)

  const rawView = params.get('view')
  const view: CatalogPreviewView = rawView === 'iso' ? 'iso' : 'ortho'

  const rawLighting = params.get('lighting')
  const lighting: BoardLightingPreset =
    rawLighting === 'medieval-warm' ||
    rawLighting === 'twilight' ||
    rawLighting === 'torchlight' ||
    rawLighting === 'neutral-inspection'
      ? rawLighting
      : 'neutral-inspection'

  const rawMode = params.get('mode')
  const mode: FloorRenderMode =
    rawMode === 'reference-scan' ? 'reference-scan' : 'modular-pbr'

  return { view, lighting, mode }
}

/**
 * Monta um tabuleiro de estresse determinístico 2×2 (36 zonas, peças rotacionadas em 0°, 90°, 180° e 270°)
 * que exercita simultaneamente todas as regras do resolvedor e renderizador modular:
 * - street ↔ street (open) com anti-repetição
 * - street ↔ building (door) com soleira + degrau + exclusão de decalques
 * - street ↔ building (wall) com transição cutaway-wall-trim
 * - building ↔ building (open, door, wall) com coerência de cômodo (roomGroupId/materialFamily)
 * - stairs, vault, corridor, spawn e exit
 */
export function buildFloorCatalogStressBoard(): {
  readonly assembledBoard: AssembledBoardResult
  readonly tiles: readonly BoardTileData[]
} {
  const tileDefinitions: readonly TileDefinition[] = [
    // Peça A (rot 0°): ruas abertas, prédio multi-zona (open, door, wall), porta e parede street↔building
    {
      id: 'stress-tile-a',
      face: '1R',
      gridSize: 3,
      zones: [
        { localId: 'z00', category: 'street', x: 0, y: 0 },
        { localId: 'z10', category: 'street', x: 1, y: 0 },
        { localId: 'z20', category: 'street', x: 2, y: 0 },
        { localId: 'z01', category: 'street', x: 0, y: 1 },
        { localId: 'z11', category: 'building', x: 1, y: 1 },
        { localId: 'z21', category: 'building', x: 2, y: 1 },
        { localId: 'z02', category: 'street', x: 0, y: 2 },
        { localId: 'z12', category: 'building', x: 1, y: 2 },
        { localId: 'z22', category: 'building', x: 2, y: 2 },
      ],
      connections: [
        { localId: 'c1', fromLocalZoneId: 'z00', toLocalZoneId: 'z10', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c2', fromLocalZoneId: 'z10', toLocalZoneId: 'z20', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c3', fromLocalZoneId: 'z00', toLocalZoneId: 'z01', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c4', fromLocalZoneId: 'z01', toLocalZoneId: 'z02', kind: 'open', passage: 'open', visibility: 'clear' },
        // street ↔ building (door)
        { localId: 'c5', fromLocalZoneId: 'z10', toLocalZoneId: 'z11', kind: 'door', passage: 'blocked', visibility: 'blocked', doorLocalId: 'd-ext-1', doorInitialState: 'closed' },
        { localId: 'c6', fromLocalZoneId: 'z02', toLocalZoneId: 'z12', kind: 'door', passage: 'open', visibility: 'clear', doorLocalId: 'd-ext-2', doorInitialState: 'open' },
        // street ↔ building (wall)
        { localId: 'c7', fromLocalZoneId: 'z20', toLocalZoneId: 'z21', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c8', fromLocalZoneId: 'z01', toLocalZoneId: 'z11', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        // building ↔ building (open, door, wall)
        { localId: 'c9', fromLocalZoneId: 'z11', toLocalZoneId: 'z21', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c10', fromLocalZoneId: 'z11', toLocalZoneId: 'z12', kind: 'door', passage: 'open', visibility: 'clear', doorLocalId: 'd-int-1', doorInitialState: 'open' },
        { localId: 'c11', fromLocalZoneId: 'z21', toLocalZoneId: 'z22', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c12', fromLocalZoneId: 'z12', toLocalZoneId: 'z22', kind: 'open', passage: 'open', visibility: 'clear' },
      ],
      edgeConnectors: [
        { localZoneId: 'z20', edge: 'east', slot: 0, kind: 'open', passage: 'open', visibility: 'clear' },
        { localZoneId: 'z02', edge: 'south', slot: 2, kind: 'open', passage: 'open', visibility: 'clear' },
      ],
    },
    // Peça B (rot 90°): corridor, vault com stairs, exit e prédio interno
    {
      id: 'stress-tile-b',
      face: '2R',
      gridSize: 3,
      zones: [
        { localId: 'z00', category: 'street', x: 0, y: 0 },
        { localId: 'z10', category: 'corridor', x: 1, y: 0 },
        { localId: 'z20', category: 'vault', x: 2, y: 0 },
        { localId: 'z01', category: 'street', x: 0, y: 1 },
        { localId: 'z11', category: 'building', x: 1, y: 1 },
        { localId: 'z21', category: 'building', x: 2, y: 1 },
        { localId: 'z02', category: 'street', x: 0, y: 2 },
        { localId: 'z12', category: 'building', x: 1, y: 2 },
        { localId: 'z22', category: 'exit', x: 2, y: 2 },
      ],
      connections: [
        { localId: 'c1', fromLocalZoneId: 'z00', toLocalZoneId: 'z10', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c2', fromLocalZoneId: 'z10', toLocalZoneId: 'z20', kind: 'stairs', passage: 'open', visibility: 'clear', direction: 'east' },
        { localId: 'c3', fromLocalZoneId: 'z00', toLocalZoneId: 'z01', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c4', fromLocalZoneId: 'z01', toLocalZoneId: 'z02', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c5', fromLocalZoneId: 'z01', toLocalZoneId: 'z11', kind: 'door', passage: 'blocked', visibility: 'blocked', doorLocalId: 'd-b-ext', doorInitialState: 'closed' },
        { localId: 'c6', fromLocalZoneId: 'z11', toLocalZoneId: 'z21', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c7', fromLocalZoneId: 'z11', toLocalZoneId: 'z12', kind: 'door', passage: 'open', visibility: 'clear', doorLocalId: 'd-b-int', doorInitialState: 'open' },
        { localId: 'c8', fromLocalZoneId: 'z21', toLocalZoneId: 'z22', kind: 'door', passage: 'open', visibility: 'clear', doorLocalId: 'd-b-exit', doorInitialState: 'open' },
        { localId: 'c9', fromLocalZoneId: 'z02', toLocalZoneId: 'z12', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c10', fromLocalZoneId: 'z12', toLocalZoneId: 'z22', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c11', fromLocalZoneId: 'z10', toLocalZoneId: 'z11', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c12', fromLocalZoneId: 'z20', toLocalZoneId: 'z21', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
      ],
      edgeConnectors: [
        // Em rotação 90°, borda 'north' local vira 'east' global; 'west' local vira 'north'; 'south' local vira 'west'
        // Slot 2 na borda 'south' local (z02) ao girar 90° vira borda 'west' slot 2 -> encaixa em east slot 0 da peça A!
        { localZoneId: 'z02', edge: 'south', slot: 2, kind: 'open', passage: 'open', visibility: 'clear' },
      ],
    },
    // Peça C (rot 180°): spawn, corredor de ruas abertas, prédio de 3 zonas em L
    {
      id: 'stress-tile-c',
      face: '3R',
      gridSize: 3,
      zones: [
        { localId: 'z00', category: 'building', x: 0, y: 0 },
        { localId: 'z10', category: 'building', x: 1, y: 0 },
        { localId: 'z20', category: 'street', x: 2, y: 0 },
        { localId: 'z01', category: 'building', x: 0, y: 1 },
        { localId: 'z11', category: 'street', x: 1, y: 1 },
        { localId: 'z21', category: 'street', x: 2, y: 1 },
        { localId: 'z02', category: 'spawn', x: 0, y: 2 },
        { localId: 'z12', category: 'street', x: 1, y: 2 },
        { localId: 'z22', category: 'street', x: 2, y: 2 },
      ],
      connections: [
        { localId: 'c1', fromLocalZoneId: 'z00', toLocalZoneId: 'z10', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c2', fromLocalZoneId: 'z00', toLocalZoneId: 'z01', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c3', fromLocalZoneId: 'z10', toLocalZoneId: 'z11', kind: 'door', passage: 'blocked', visibility: 'blocked', doorLocalId: 'd-c-1', doorInitialState: 'closed' },
        { localId: 'c4', fromLocalZoneId: 'z01', toLocalZoneId: 'z11', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c5', fromLocalZoneId: 'z10', toLocalZoneId: 'z20', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c6', fromLocalZoneId: 'z01', toLocalZoneId: 'z02', kind: 'door', passage: 'open', visibility: 'clear', doorLocalId: 'd-c-2', doorInitialState: 'open' },
        { localId: 'c7', fromLocalZoneId: 'z11', toLocalZoneId: 'z21', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c8', fromLocalZoneId: 'z20', toLocalZoneId: 'z21', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c9', fromLocalZoneId: 'z21', toLocalZoneId: 'z22', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c10', fromLocalZoneId: 'z11', toLocalZoneId: 'z12', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c11', fromLocalZoneId: 'z02', toLocalZoneId: 'z12', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c12', fromLocalZoneId: 'z12', toLocalZoneId: 'z22', kind: 'open', passage: 'open', visibility: 'clear' },
      ],
      edgeConnectors: [
        // Em rotação 180°, borda 'south' local slot 0 (z22) vira 'north' global slot 0 -> encaixa em south slot 2 da peça A!
        { localZoneId: 'z22', edge: 'south', slot: 0, kind: 'open', passage: 'open', visibility: 'clear' },
      ],
    },
    // Peça D (rot 270°): segunda área de vault + stairs, ruas abertas e prédio dividido por porta interna
    {
      id: 'stress-tile-d',
      face: '5R',
      gridSize: 3,
      zones: [
        { localId: 'z00', category: 'street', x: 0, y: 0 },
        { localId: 'z10', category: 'street', x: 1, y: 0 },
        { localId: 'z20', category: 'street', x: 2, y: 0 },
        { localId: 'z01', category: 'building', x: 0, y: 1 },
        { localId: 'z11', category: 'building', x: 1, y: 1 },
        { localId: 'z21', category: 'corridor', x: 2, y: 1 },
        { localId: 'z02', category: 'building', x: 0, y: 2 },
        { localId: 'z12', category: 'vault', x: 1, y: 2 },
        { localId: 'z22', category: 'street', x: 2, y: 2 },
      ],
      connections: [
        { localId: 'c1', fromLocalZoneId: 'z00', toLocalZoneId: 'z10', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c2', fromLocalZoneId: 'z10', toLocalZoneId: 'z20', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c3', fromLocalZoneId: 'z20', toLocalZoneId: 'z21', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c4', fromLocalZoneId: 'z21', toLocalZoneId: 'z22', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c5', fromLocalZoneId: 'z00', toLocalZoneId: 'z01', kind: 'door', passage: 'blocked', visibility: 'blocked', doorLocalId: 'd-d-ext', doorInitialState: 'closed' },
        { localId: 'c6', fromLocalZoneId: 'z10', toLocalZoneId: 'z11', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c7', fromLocalZoneId: 'z01', toLocalZoneId: 'z11', kind: 'door', passage: 'open', visibility: 'clear', doorLocalId: 'd-d-int', doorInitialState: 'open' },
        { localId: 'c8', fromLocalZoneId: 'z01', toLocalZoneId: 'z02', kind: 'open', passage: 'open', visibility: 'clear' },
        { localId: 'c9', fromLocalZoneId: 'z11', toLocalZoneId: 'z21', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c10', fromLocalZoneId: 'z02', toLocalZoneId: 'z12', kind: 'stairs', passage: 'open', visibility: 'clear', direction: 'east' },
        { localId: 'c11', fromLocalZoneId: 'z11', toLocalZoneId: 'z12', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
        { localId: 'c12', fromLocalZoneId: 'z12', toLocalZoneId: 'z22', kind: 'wall', passage: 'blocked', visibility: 'blocked' },
      ],
      edgeConnectors: [],
    },
  ]

  const placements: readonly PlacedTile[] = [
    { tileInstanceId: 'tile-0-0', tileDefId: 'stress-tile-a', col: 0, row: 0, rotation: 0 },
    { tileInstanceId: 'tile-1-0', tileDefId: 'stress-tile-b', col: 1, row: 0, rotation: 90 },
    { tileInstanceId: 'tile-0-1', tileDefId: 'stress-tile-c', col: 0, row: 1, rotation: 180 },
    { tileInstanceId: 'tile-1-1', tileDefId: 'stress-tile-d', col: 1, row: 1, rotation: 270 },
  ]

  const definitionsById: Record<string, TileDefinition> = {}
  for (const def of tileDefinitions) {
    definitionsById[def.id] = def
  }
  const assembledBoard = assembleBoardGraph(definitionsById, placements)

  const tiles: BoardTileData[] = placements.map(p => {
    const def = tileDefinitions.find(d => d.id === p.tileDefId)!
    return {
      id: p.tileInstanceId,
      face: def.face,
      coord: { col: p.col, row: p.row },
      orientation: p.rotation,
      textureRef: DEFAULT_REFERENCE_TEXTURES[def.face] ?? null,
      gridSize: def.gridSize,
    }
  })

  return { assembledBoard, tiles }
}

function CatalogCameraRig({
  view,
  bounds,
}: {
  readonly view: CatalogPreviewView
  readonly bounds: BoardBounds | null
}) {
  const { camera, size, invalidate } = useThree()

  useEffect(() => {
    const width = bounds?.width ?? 10
    const depth = bounds?.depth ?? 10

    if (view === 'ortho' && camera instanceof THREE.OrthographicCamera) {
      const margin = 1.16
      const zoomX = size.width / (width * margin)
      const zoomZ = size.height / (depth * margin)
      camera.zoom = Math.max(10, Math.min(zoomX, zoomZ))
      camera.position.set(0, 22, 0)
      camera.up.set(0, 0, -1)
      camera.lookAt(0, 0, 0)
      camera.updateProjectionMatrix()
      invalidate()
    } else if (view === 'iso' && camera instanceof THREE.PerspectiveCamera) {
      const span = Math.max(width, depth)
      camera.position.set(span * 0.85, span * 1.05, span * 0.92)
      camera.up.set(0, 1, 0)
      camera.lookAt(0, 0, 0)
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [view, bounds, camera, size.width, size.height, invalidate])

  return view === 'iso' ? (
    <OrbitControls makeDefault target={[0, 0, 0]} enableDamping={false} />
  ) : null
}

function formatStatsSummary(metrics: FloorCatalogMetrics): string {
  return [
    `modo=${metrics.renderMode}`,
    `vista=${metrics.view}`,
    `luz=${metrics.lighting}`,
    `zonas=${metrics.zoneCount}`,
    `trans=${metrics.transitionCount}`,
    `portas=${metrics.doorExclusionCount}`,
    `decals=${metrics.decalCount}`,
    `tex=${metrics.loadedTextures} (err=${metrics.failedTextures})`,
    `valid=${metrics.validationPassed ? 'ok' : 'fail'}`,
  ].join(' · ')
}

export function FloorCatalogPreview() {
  const query = useMemo(() => parseQueryParams(), [])
  const { assembledBoard, tiles } = useMemo(() => buildFloorCatalogStressBoard(), [])

  const [manifest, setManifest] = useState<FloorTextureManifest | null>(null)
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [bounds, setBounds] = useState<BoardBounds | null>(null)

  // Rastreamento de estados de texturas carregadas / com erro
  const modularAssetStatesRef = useRef<Map<string, ModularTextureStateEvent['state']>>(
    new Map(),
  )
  const scanTileStatesRef = useRef<Map<string, BoardTileLoadingChangeEvent['state']>>(
    new Map(),
  )
  const [textureCounts, setTextureCounts] = useState<{
    readonly loaded: number
    readonly failed: number
    readonly settled: boolean
  }>({ loaded: 0, failed: 0, settled: false })
  const [ready, setReady] = useState(false)

  // Carrega o manifesto público /textures/floor/manifest.json
  useEffect(() => {
    let cancelled = false
    fetch(FLOOR_MANIFEST_PUBLIC_PATH)
      .then(async res => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} ao carregar ${FLOOR_MANIFEST_PUBLIC_PATH}`)
        }
        const json: unknown = await res.json()
        return parseFloorManifest(json)
      })
      .then(parsed => {
        if (!cancelled) {
          setManifest(parsed)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setManifestError(err instanceof Error ? err.message : String(err))
          setManifest(DEFAULT_FLOOR_MANIFEST)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const floorPlan: BoardFloorPlan | null = useMemo(() => {
    if (!manifest) return null
    return resolveBoardFloorPlan({
      missionId: 'floor-catalog-stress-2x2',
      assembledBoard,
      manifest,
    })
  }, [assembledBoard, manifest])

  const validation = useMemo(() => {
    if (!floorPlan || !manifest) return null
    return validateFloorPlan(floorPlan, assembledBoard, manifest)
  }, [floorPlan, assembledBoard, manifest])

  const expectedModularAssets = useMemo(() => {
    const keys = new Set<string>()
    if (!floorPlan) return keys
    for (const z of floorPlan.zones) {
      keys.add(`variant:${z.variantId}`)
    }
    for (const d of floorPlan.decals) {
      keys.add(`decal:${d.decalId}`)
    }
    return keys
  }, [floorPlan])

  const recomputeModularCounts = useCallback(() => {
    const map = modularAssetStatesRef.current
    let loaded = 0
    let failed = 0
    let settledCount = 0

    for (const key of expectedModularAssets) {
      const st = map.get(key)
      if (st === 'loaded') {
        loaded += 1
        settledCount += 1
      } else if (st === 'error') {
        failed += 1
        settledCount += 1
      } else if (st === 'fallback') {
        settledCount += 1
      }
    }

    const settled =
      expectedModularAssets.size > 0 && settledCount >= expectedModularAssets.size
    setTextureCounts({ loaded, failed, settled })
  }, [expectedModularAssets])

  const handleModularTextureState = useCallback(
    (event: ModularTextureStateEvent) => {
      modularAssetStatesRef.current.set(`${event.assetType}:${event.assetKey}`, event.state)
      recomputeModularCounts()
    },
    [recomputeModularCounts],
  )

  const handleScanTileLoadingState = useCallback(
    (event: BoardTileLoadingChangeEvent) => {
      scanTileStatesRef.current.set(event.tileId, event.state)
      let loaded = 0
      let failed = 0
      let settledCount = 0

      for (const tile of tiles) {
        const st = scanTileStatesRef.current.get(tile.id)
        if (st === 'loaded') {
          loaded += 1
          settledCount += 1
        } else if (st === 'error') {
          failed += 1
          settledCount += 1
        } else if (st === 'missing') {
          settledCount += 1
        }
      }

      const settled = tiles.length > 0 && settledCount >= tiles.length
      setTextureCounts({ loaded, failed, settled })
    },
    [tiles],
  )

  // Aguarda 2 animation frames após todas as texturas estabilizarem para garantir pintura no WebGL
  useEffect(() => {
    if (!manifest || !floorPlan || !textureCounts.settled) {
      setReady(false)
      return
    }
    let raf1 = 0
    let raf2 = 0
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setReady(true)
      })
    })
    return () => {
      window.cancelAnimationFrame(raf1)
      window.cancelAnimationFrame(raf2)
    }
  }, [manifest, floorPlan, textureCounts.settled])

  const metrics: FloorCatalogMetrics = useMemo(
    () => ({
      ready,
      renderMode: query.mode,
      view: query.view,
      lighting: query.lighting,
      zoneCount: floorPlan?.zones.length ?? 0,
      transitionCount: floorPlan?.transitions.length ?? 0,
      doorExclusionCount: floorPlan?.doorExclusions.length ?? 0,
      decalCount: floorPlan?.decals.length ?? 0,
      validationPassed:
        validation !== null &&
        validation.valid &&
        assembledBoard.mismatches.length === 0 &&
        manifestError === null,
      loadedTextures: textureCounts.loaded,
      failedTextures: textureCounts.failed,
    }),
    [
      ready,
      query.mode,
      query.view,
      query.lighting,
      floorPlan,
      validation,
      assembledBoard.mismatches.length,
      manifestError,
      textureCounts.loaded,
      textureCounts.failed,
    ],
  )

  useEffect(() => {
    window.__FLOOR_CATALOG_METRICS__ = metrics
  }, [metrics])

  const canvasKey = `${query.view}:${query.mode}:${query.lighting}`

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {manifest && floorPlan ? (
        <Canvas
          key={canvasKey}
          frameloop="demand"
          shadows
          orthographic={query.view === 'ortho'}
          dpr={[1, 2]}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          camera={
            query.view === 'ortho'
              ? { position: [0, 22, 0], near: 0.1, far: 100, zoom: 60 }
              : { position: [9, 11, 10], fov: 38, near: 0.1, far: 150 }
          }
          style={{ width: '100%', height: '100%', display: 'block' }}
        >
          <color attach="background" args={['#141210']} />
          <CatalogCameraRig view={query.view} bounds={bounds} />
          <BoardRenderer
            tiles={tiles}
            renderMode={query.mode}
            floorPlan={floorPlan}
            floorManifest={manifest}
            lighting={{ preset: query.lighting, castShadows: true }}
            onBoundsChange={setBounds}
            onTileLoadingStateChange={
              query.mode === 'reference-scan' ? handleScanTileLoadingState : undefined
            }
            onModularTextureStateChange={
              query.mode === 'modular-pbr' ? handleModularTextureState : undefined
            }
          />
        </Canvas>
      ) : null}

      <div
        data-testid="floor-catalog-hud"
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          padding: '6px 10px',
          borderRadius: 6,
          background: 'rgba(18, 15, 12, 0.82)',
          border: '1px solid rgba(196, 164, 112, 0.35)',
          fontSize: 12,
          lineHeight: 1.4,
          pointerEvents: 'none',
          color: '#e8dfd1',
        }}
      >
        <div>
          <strong>Floor Catalog Preview</strong> · {ready ? 'READY' : 'LOADING'}
        </div>
        <div style={{ opacity: 0.88 }}>{formatStatsSummary(metrics)}</div>
        {manifestError ? (
          <div style={{ color: '#f87171' }}>Manifesto: {manifestError}</div>
        ) : null}
      </div>
    </div>
  )
}
