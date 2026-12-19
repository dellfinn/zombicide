import { useEffect, useMemo } from 'react'
import { SoftShadows } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import type { BoardBounds, BoardLightingConfig, BoardLightingPreset } from './types'

export interface BoardLightingProps {
  readonly bounds: BoardBounds
  readonly config?: BoardLightingConfig
}

interface PresetValues {
  readonly skyColor: string
  readonly groundColor: string
  readonly hemiIntensity: number
  readonly keyColor: string
  readonly keyIntensity: number
  readonly fillColor: string
  readonly fillIntensity: number
  readonly torchColor: string
  readonly torchIntensity: number
  readonly defaultTorches: boolean
}

const PRESETS: Readonly<Record<BoardLightingPreset, PresetValues>> = {
  twilight: {
    skyColor: '#8aa6c8', groundColor: '#362a28', hemiIntensity: 0.56,
    keyColor: '#f6d8ae', keyIntensity: 0.94,
    fillColor: '#7ca2dc', fillIntensity: 0.36,
    torchColor: '#ff8a38', torchIntensity: 9.5, defaultTorches: false,
  },
  'medieval-warm': {
    skyColor: '#f5e4cb',
    groundColor: '#1d222e',
    hemiIntensity: 0.52,
    keyColor: '#ffe4bc',
    keyIntensity: 1.0,
    fillColor: '#8ea4c8',
    fillIntensity: 0.24,
    torchColor: '#ff9e4a',
    torchIntensity: 1.4,
    defaultTorches: true,
  },
  torchlight: {
    skyColor: '#e8cfa8',
    groundColor: '#1b1d28',
    hemiIntensity: 0.72,
    keyColor: '#ffca82',
    keyIntensity: 1.35,
    fillColor: '#6f85ad',
    fillIntensity: 0.3,
    torchColor: '#ff8226',
    torchIntensity: 10,
    defaultTorches: true,
  },
  'neutral-inspection': {
    skyColor: '#ffffff',
    groundColor: '#d0d4dc',
    hemiIntensity: 1.4,
    keyColor: '#ffffff',
    keyIntensity: 1.3,
    fillColor: '#ffffff',
    fillIntensity: 0.35,
    torchColor: '#ffdfb0',
    torchIntensity: 0,
    defaultTorches: false,
  },
}

/**
 * Iluminação quente medieval configurável com sombras suaves proporcionais ao `BoardBounds`.
 */
export function BoardLighting({ bounds, config }: BoardLightingProps) {
  const invalidate = useThree(state => state.invalidate)

  const presetKey: BoardLightingPreset = config?.preset ?? 'medieval-warm'
  const preset = PRESETS[presetKey]
  const castShadows = config?.castShadows ?? true
  const shadowMapSize = config?.shadowMapSize ?? 1536
  const ambientIntensity = config?.ambientIntensity ?? preset.hemiIntensity
  const keyLightIntensity = config?.keyLightIntensity ?? preset.keyIntensity
  const enableCornerTorches = config?.enableCornerTorches ?? preset.defaultTorches

  const shadowExtent = useMemo(() => {
    const halfSpan = Math.max(bounds.width, bounds.depth, 5) * 0.65
    return halfSpan
  }, [bounds.width, bounds.depth])

  const torchPositions = useMemo((): readonly (readonly [number, number, number])[] => {
    if (!enableCornerTorches || preset.torchIntensity <= 0) return []
    const insetX = Math.max(bounds.width / 2 - 0.8, 1.5)
    const insetZ = Math.max(bounds.depth / 2 - 0.8, 1.5)
    return [
      [-insetX, 3.2, -insetZ],
      [insetX, 3.2, -insetZ],
      [-insetX, 3.2, insetZ],
      [insetX, 3.2, insetZ],
    ]
  }, [bounds.width, bounds.depth, enableCornerTorches, preset.torchIntensity])

  useEffect(() => {
    invalidate()
  }, [
    invalidate,
    presetKey,
    castShadows,
    shadowMapSize,
    ambientIntensity,
    keyLightIntensity,
    enableCornerTorches,
    shadowExtent,
  ])

  const lightHeight = Math.max(12, Math.max(bounds.width, bounds.depth) * 1.1)

  return (
    <group name="board-lighting">
      {castShadows ? <SoftShadows size={18} samples={10} focus={0.45} /> : null}
      <hemisphereLight
        args={[preset.skyColor, preset.groundColor, ambientIntensity]}
      />
      <directionalLight
        position={[-shadowExtent * 0.65, lightHeight, shadowExtent * 0.5]}
        intensity={keyLightIntensity}
        color={preset.keyColor}
        castShadow={castShadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.00025}
        shadow-normalBias={0.015}
        shadow-camera-near={1}
        shadow-camera-far={lightHeight * 3}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
      />
      <directionalLight
        position={[shadowExtent * 0.7, lightHeight * 0.7, -shadowExtent * 0.6]}
        intensity={preset.fillIntensity}
        color={preset.fillColor}
      />
      {torchPositions.map((pos, index) => (
        <pointLight
          key={`torch-${index}`}
          position={[pos[0], pos[1], pos[2]]}
          color={preset.torchColor}
          intensity={preset.torchIntensity}
          distance={Math.max(bounds.tileSize * 1.8, 7)}
          decay={2}
        />
      ))}
    </group>
  )
}
