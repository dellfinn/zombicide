import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { BoardFloorPlan, BoardGridMetrics } from './contractTypes.ts'
import {
  computeRoadNetworkPlacements,
  getRoadVariantPbrUrls,
  type RoadVariantId,
} from './roadOverlayMath.ts'

export interface RoadNetworkLayerProps {
  readonly plan: BoardFloorPlan
  readonly boardMetrics: BoardGridMetrics
  readonly gridSize: number
  readonly sharedUnitPlane: THREE.PlaneGeometry
  readonly seed?: number
  readonly receiveShadow?: boolean
}

interface RoadVariantMaterialEntry {
  readonly material: THREE.MeshStandardMaterial
  readonly textures: THREE.Texture[]
}

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => null
const DEFAULT_ANISOTROPY = 8

function configureRoadTexture(
  texture: THREE.Texture,
  channel: 'albedo' | 'normal' | 'roughness',
): THREE.Texture {
  texture.colorSpace =
    channel === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = DEFAULT_ANISOTROPY
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function createRoadVariantMaterial(): THREE.MeshStandardMaterial {
  // Inicia invisível (opacity: 0) para fallback silencioso enquanto/se o albedo .webp não existir em disco.
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    roughness: 0.9,
    metalness: 0.04,
  })
}

/**
 * Camada 3D de estradas interconectadas em `Y = 0.0015` (`ROAD_NETWORK_Y`),
 * posicionada acima do piso base PBR (`Y = 0`) e abaixo dos decalques (`Y = 0.004`).
 *
 * - Carrega texturas PBR (`albedo` sRGB, `normal` e `roughness` NoColorSpace) via `THREE.TextureLoader`
 *   com cache por variante e fallback silencioso caso algum `.webp` ainda não exista em disco.
 * - `raycast={() => null}` para nunca bloquear cliques nas zonas ou miniaturas.
 * - Compatível com `frameloop="demand"` (`invalidate()` ao carregar texturas) e `dispose()` limpo no unmount.
 */
export function RoadNetworkLayer({
  plan,
  boardMetrics,
  gridSize,
  sharedUnitPlane,
  seed,
  receiveShadow = true,
}: RoadNetworkLayerProps) {
  const invalidate = useThree(state => state.invalidate)

  const placements = useMemo(
    () => computeRoadNetworkPlacements(plan, boardMetrics, gridSize, seed),
    [plan, boardMetrics, gridSize, seed],
  )

  const cacheRef = useRef<Map<RoadVariantId, RoadVariantMaterialEntry>>(new Map())
  const disposedRef = useRef(false)
  const invalidateRef = useRef(invalidate)
  invalidateRef.current = invalidate

  // Cria materiais em cache sob demanda apenas para variantes presentes nos placements atuais
  const materialByVariant = useMemo(() => {
    const cache = cacheRef.current
    const active = new Map<RoadVariantId, THREE.MeshStandardMaterial>()

    for (const placement of placements) {
      let entry = cache.get(placement.variantId)
      if (!entry) {
        entry = {
          material: createRoadVariantMaterial(),
          textures: [],
        }
        cache.set(placement.variantId, entry)
      }
      active.set(placement.variantId, entry.material)
    }

    return active
  }, [placements])

  const startedLoadsRef = useRef<Set<RoadVariantId>>(new Set())

  // Carrega texturas PBR sob demanda para novas variantes no cache
  useEffect(() => {
    disposedRef.current = false
    const loader = new THREE.TextureLoader()
    loader.setCrossOrigin('anonymous')

    for (const variantId of materialByVariant.keys()) {
      if (startedLoadsRef.current.has(variantId)) continue
      const entry = cacheRef.current.get(variantId)
      if (!entry) continue

      startedLoadsRef.current.add(variantId)
      const urls = getRoadVariantPbrUrls(variantId)

      const loadChannel = (
        channel: 'albedo' | 'normal' | 'roughness',
        url: string,
      ) => {
        loader.load(
          url,
          texture => {
            if (disposedRef.current || cacheRef.current.get(variantId) !== entry) {
              texture.dispose()
              return
            }

            configureRoadTexture(texture, channel)
            entry.textures.push(texture)

            if (channel === 'albedo') {
              entry.material.map = texture
              entry.material.opacity = 1
            } else if (channel === 'normal') {
              entry.material.normalMap = texture
              entry.material.normalScale.set(0.85, 0.85)
            } else if (channel === 'roughness') {
              entry.material.roughnessMap = texture
              entry.material.roughness = 1.0
            }

            entry.material.needsUpdate = true
            invalidateRef.current()
          },
          undefined,
          () => {
            // Fallback silencioso intencional: mantém opacity=0 se o albedo ainda não existir em disco.
          },
        )
      }

      loadChannel('albedo', urls.albedo)
      loadChannel('normal', urls.normal)
      loadChannel('roughness', urls.roughness)
    }

    invalidateRef.current()
  }, [materialByVariant])

  // Limpeza completa de texturas e materiais no unmount
  useEffect(() => {
    const cache = cacheRef.current
    const startedLoads = startedLoadsRef.current
    return () => {
      disposedRef.current = true
      for (const entry of cache.values()) {
        for (const texture of entry.textures) {
          texture.dispose()
        }
        entry.textures.length = 0
        entry.material.dispose()
      }
      cache.clear()
      startedLoads.clear()
    }
  }, [])

  if (placements.length === 0) return null

  return (
    <group name="modular-floor-layer-road-network" raycast={NOOP_RAYCAST}>
      {placements.map(placement => {
        const material = materialByVariant.get(placement.variantId)
        if (!material) return null

        return (
          <mesh
            key={placement.zoneId}
            name={`road-network-${placement.zoneId}`}
            geometry={sharedUnitPlane}
            material={material}
            position={[
              placement.position[0],
              placement.position[1],
              placement.position[2],
            ]}
            rotation={[-Math.PI / 2, 0, placement.rotationY]}
            scale={[placement.width, placement.depth, 1]}
            receiveShadow={receiveShadow}
            raycast={NOOP_RAYCAST}
          />
        )
      })}
    </group>
  )
}
