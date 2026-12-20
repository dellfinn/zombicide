import { DEFAULT_TILE_SIZE, getTileScaleRatio, type SpawnZoneVariant } from './types.ts'

export const SPAWN_SEAL_TEXTURE_URL = '/assets/effects/spawn-rune-seal.webp'

/** Diâmetro base do selo rúnico no piso para DEFAULT_TILE_SIZE = 5. */
export const SPAWN_SEAL_BASE_DIAMETER = 1.68

/** Quantidade determinística de brasas/partículas ascendentes por portal ativo. */
export const SPAWN_SEAL_SPARK_COUNT = 48

export type SpawnMarkerColor = 'red' | 'blue' | 'green'

export interface SpawnSealPalette {
  readonly useNativeSealColors: boolean
  readonly sealTint: string
  readonly glowColor: string
  readonly smokeBaseColor: string
  readonly smokeTipColor: string
  readonly sparkCoreColor: string
  readonly sparkEdgeColor: string
  readonly lightColor: string
  readonly lightIntensity: number
}

export interface SpawnSealMetrics {
  readonly scaleFactor: number
  readonly sealDiameter: number
  readonly sealElevationY: number
  readonly smokeWidth: number
  readonly smokeHeight: number
  readonly smokeCenterY: number
  readonly sparkRadiusMin: number
  readonly sparkRadiusMax: number
  readonly sparkRiseHeight: number
  readonly lightHeight: number
  readonly lightDistance: number
  readonly hitboxRadius: number
}

export function getSpawnSealPalette(
  variant: SpawnZoneVariant = 'standard',
  color: SpawnMarkerColor = 'red',
  active: boolean = true,
): SpawnSealPalette {
  if (!active) {
    return {
      useNativeSealColors: false,
      sealTint: '#6e6462',
      glowColor: '#261e1d',
      smokeBaseColor: '#3a2c2b',
      smokeTipColor: '#221c1c',
      sparkCoreColor: '#7a706d',
      sparkEdgeColor: '#3a3230',
      lightColor: '#3a2a28',
      lightIntensity: 0,
    }
  }

  if (variant === 'necromancer') {
    return {
      useNativeSealColors: false,
      sealTint: '#d074ff',
      glowColor: '#8d30e8',
      smokeBaseColor: '#b958ff',
      smokeTipColor: '#5c1d96',
      sparkCoreColor: '#f3d4ff',
      sparkEdgeColor: '#9f3dff',
      lightColor: '#b85eff',
      lightIntensity: 1.55,
    }
  }

  if (color === 'blue') {
    return {
      useNativeSealColors: false,
      sealTint: '#5cb8ff',
      glowColor: '#1f70d6',
      smokeBaseColor: '#4fa8ff',
      smokeTipColor: '#1a4c8f',
      sparkCoreColor: '#d9f0ff',
      sparkEdgeColor: '#2c84f0',
      lightColor: '#4aa3ff',
      lightIntensity: 1.35,
    }
  }

  if (color === 'green') {
    return {
      useNativeSealColors: false,
      sealTint: '#5ce68a',
      glowColor: '#1e994b',
      smokeBaseColor: '#4ad67a',
      smokeTipColor: '#195e32',
      sparkCoreColor: '#dbffe6',
      sparkEdgeColor: '#24b85b',
      lightColor: '#48de7b',
      lightIntensity: 1.35,
    }
  }

  // Padrão Zombicide Black Plague / referência hud-base-bg3.jpg:
  // fogo laranja-avermelhado incandescente com fumaça rubra etérea.
  return {
    useNativeSealColors: true,
    sealTint: '#ff642c',
    glowColor: '#e83a14',
    smokeBaseColor: '#ff5c33',
    smokeTipColor: '#9e261b',
    sparkCoreColor: '#ffd480',
    sparkEdgeColor: '#ff4b1f',
    lightColor: '#ff5c28',
    lightIntensity: variant === 'breach' ? 1.85 : 1.5,
  }
}

export function computeSpawnSealMetrics(
  tileSize: number = DEFAULT_TILE_SIZE,
  zoneBounds?: { readonly width: number; readonly depth: number },
): SpawnSealMetrics {
  const safeTileSize = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE
  const scaleFactor = getTileScaleRatio(safeTileSize)

  // Garante folga segura (parede + margem visual) para o selo jamais entrar embaixo de paredes
  const wallClearance = 0.44 * scaleFactor
  const maxSafeDiameter =
    zoneBounds && Number.isFinite(zoneBounds.width) && Number.isFinite(zoneBounds.depth)
      ? Math.max(0.45 * scaleFactor, Math.min(zoneBounds.width, zoneBounds.depth) - wallClearance)
      : SPAWN_SEAL_BASE_DIAMETER * scaleFactor
  const sealDiameter = Math.min(SPAWN_SEAL_BASE_DIAMETER * scaleFactor, maxSafeDiameter)
  const diameterRatio = sealDiameter / SPAWN_SEAL_BASE_DIAMETER

  return {
    scaleFactor,
    sealDiameter,
    sealElevationY: 0.028,
    smokeWidth: 1.72 * diameterRatio,
    smokeHeight: 1.92 * diameterRatio,
    smokeCenterY: 0.86 * diameterRatio,
    sparkRadiusMin: 0.12 * diameterRatio,
    sparkRadiusMax: 0.54 * diameterRatio,
    sparkRiseHeight: 1.52 * diameterRatio,
    lightHeight: 0.55 * scaleFactor,
    lightDistance: 2.35 * scaleFactor,
    hitboxRadius: sealDiameter * 0.46,
  }
}

/**
 * Gera seeds determinísticas [angle, phase, radialRatio] para cada brasa ascendente,
 * sem utilizar Math.random().
 */
export function generateSpawnSparkSeeds(
  count: number = SPAWN_SEAL_SPARK_COUNT,
): Float32Array {
  const safeCount = Math.max(0, Math.floor(count))
  const out = new Float32Array(safeCount * 3)
  for (let i = 0; i < safeCount; i++) {
    out[i * 3] = i * 2.399963229728653 // ângulo áureo
    out[i * 3 + 1] = (i * 0.6180339887498949) % 1 // fase vertical [0..1)
    out[i * 3 + 2] = (i * 0.3157894736842105 + 0.13) % 1 // raio relativo [0..1)
  }
  return out
}
