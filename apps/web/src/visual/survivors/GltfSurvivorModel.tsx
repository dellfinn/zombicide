import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DEFAULT_MINIATURE_BASE_HEIGHT } from './constants'
import { ProceduralSurvivorMesh } from './ProceduralSurvivorMesh'
import {
  disposeObject3DResources,
  type ProceduralResourcePool,
} from './proceduralAssets'
import type {
  ModelLoadStatus,
  ResolvedSurvivorVisualFlags,
  SurvivorModelSpec,
} from './types'
import { isValidModelUrl } from './visualState'

export interface GltfSurvivorModelProps {
  readonly model: SurvivorModelSpec
  readonly flags: ResolvedSurvivorVisualFlags
  readonly pool: ProceduralResourcePool
  readonly damageFlash: number
  readonly onStatusChange?: (status: ModelLoadStatus) => void
}

/**
 * Carrega um modelo GLB/GLTF quando `model.modelUrl` é válido, posicionando-o
 * sobre a base circular (Y = 0) com sombras habilitadas e dispose no unmount.
 * Em caso de URL ausente, inválida ou erro de carregamento, aplica fallback
 * automático e transparente para `ProceduralSurvivorMesh`.
 */
export function GltfSurvivorModel({
  model,
  flags,
  pool,
  damageFlash,
  onStatusChange,
}: GltfSurvivorModelProps) {
  const invalidate = useThree((state) => state.invalidate)
  const [loadedScene, setLoadedScene] = useState<THREE.Group | null>(null)
  const validUrl = isValidModelUrl(model.modelUrl) ? model.modelUrl!.trim() : null

  useEffect(() => {
    if (!validUrl) {
      setLoadedScene(null)
      onStatusChange?.(model.modelUrl ? 'fallback' : 'procedural')
      return
    }

    let cancelled = false
    let ownedScene: THREE.Group | null = null
    const loader = new GLTFLoader()

    onStatusChange?.('loading')

    loader.load(
      validUrl,
      (gltf) => {
        if (cancelled) {
          disposeObject3DResources(gltf.scene)
          return
        }

        const root = new THREE.Group()
        const sceneClone = gltf.scene
        sceneClone.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = true
            node.receiveShadow = true
          }
        })

        // Normaliza o pivô inferior do GLB para apoiar sobre a base circular.
        const box = new THREE.Box3().setFromObject(sceneClone)
        if (!box.isEmpty()) {
          const center = new THREE.Vector3()
          box.getCenter(center)
          sceneClone.position.x -= center.x
          sceneClone.position.z -= center.z
          sceneClone.position.y -= box.min.y
        }

        const scale = model.modelScale ?? 1
        root.scale.set(scale, scale, scale)
        root.position.y = DEFAULT_MINIATURE_BASE_HEIGHT + (model.modelYOffset ?? 0)
        if (model.facingOffsetRad) {
          root.rotation.y = model.facingOffsetRad
        }
        root.add(sceneClone)

        ownedScene = root
        setLoadedScene(root)
        onStatusChange?.('loaded')
        invalidate()
      },
      undefined,
      () => {
        if (cancelled) return
        setLoadedScene(null)
        onStatusChange?.('fallback')
        invalidate()
      },
    )

    return () => {
      cancelled = true
      if (ownedScene) {
        disposeObject3DResources(ownedScene)
        ownedScene = null
      }
      setLoadedScene(null)
    }
  }, [
    validUrl,
    model.modelUrl,
    model.modelScale,
    model.modelYOffset,
    model.facingOffsetRad,
    invalidate,
    onStatusChange,
  ])

  if (loadedScene) {
    return (
      <group name={`survivor-gltf-${model.modelId}`}>
        {/* Mantém a base circular colorida do jogador apoiada em Y = 0 */}
        <ProceduralSurvivorMesh
          model={model}
          flags={flags}
          pool={pool}
          damageFlash={damageFlash}
          baseOnly
        />
        <primitive object={loadedScene} />
      </group>
    )
  }

  return (
    <ProceduralSurvivorMesh
      model={model}
      flags={flags}
      pool={pool}
      damageFlash={damageFlash}
    />
  )
}
