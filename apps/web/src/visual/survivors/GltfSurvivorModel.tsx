import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  CharacterAnimationController,
  type VisualAnimationState,
} from '../animations'
import {
  cloneSkinnedGltfScene,
  getEquipmentAsset,
  loadGltfAsset,
  loadModelWithAnimations,
  resolveAssetUrl,
  type EquipmentAssetId,
} from '../assets'
import {
  attachEquipmentToSkeleton,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
  resolveEquipmentAttachment,
} from '../equipment'
import { DEFAULT_MINIATURE_BASE_HEIGHT } from './constants'
import { ProceduralSurvivorMesh } from './ProceduralSurvivorMesh'
import type { ProceduralResourcePool } from './proceduralAssets'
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
  readonly animationState?: VisualAnimationState
  readonly equippedHandItemIds?: readonly string[]
  readonly reducedMotion?: boolean
  readonly onStatusChange?: (status: ModelLoadStatus) => void
}

/**
 * Carrega o modelo GLB do herói via cache compartilhado + SkeletonUtils.clone,
 * oculta nós de apresentação soltos e a base duplicada, apoia os pés exatamente
 * sobre a base da mesa (Y = DEFAULT_MINIATURE_BASE_HEIGHT), encaixa equipamentos
 * reais nos ossos RightHand/LeftHand e executa animações esqueléticas via AnimationMixer.
 */
export function GltfSurvivorModel({
  model,
  flags,
  pool,
  damageFlash,
  animationState = 'IDLE',
  equippedHandItemIds,
  reducedMotion = false,
  onStatusChange,
}: GltfSurvivorModelProps) {
  const invalidate = useThree((state) => state.invalidate)
  const [loadedRoot, setLoadedRoot] = useState<THREE.Group | null>(null)
  const characterSceneRef = useRef<THREE.Object3D | null>(null)
  const controllerRef = useRef<CharacterAnimationController | null>(null)
  const lastAnimStateRef = useRef<VisualAnimationState | null>(null)

  const validUrl = isValidModelUrl(model.modelUrl) ? model.modelUrl!.trim() : null
  const validAnimUrl = isValidModelUrl(model.animationUrl) ? model.animationUrl!.trim() : undefined

  // 1. Carrega malha clonada (SkeletonUtils.clone) + clipes de animação
  useEffect(() => {
    if (!validUrl) {
      setLoadedRoot(null)
      characterSceneRef.current = null
      onStatusChange?.(model.modelUrl ? 'fallback' : 'procedural')
      return
    }

    let cancelled = false
    onStatusChange?.('loading')

    loadModelWithAnimations(validUrl, validAnimUrl)
      .then(({ scene, animations }) => {
        if (cancelled) return

        // Oculta objetos de apresentação soltos (Espada, Arco, Aljava etc.) e Base embutida
        // ANTES de medir bounds para evitar flutuação e base duplicada.
        prepareCharacterGltfHierarchy(scene, {
          presentationNodes: model.presentationNodes,
          hideBaseNode: Boolean(model.baseNodeName),
          baseNodeName: model.baseNodeName,
        })

        // Calcula bounds apenas dos nós visíveis para apoiar as solas exatamente em Y = 0 local
        scene.updateMatrixWorld(true)
        const box = new THREE.Box3()
        scene.traverse((node) => {
          if (node instanceof THREE.Mesh && node.visible) {
            box.expandByObject(node)
          }
        })

        if (!box.isEmpty()) {
          const center = new THREE.Vector3()
          box.getCenter(center)
          scene.position.x -= center.x
          scene.position.z -= center.z
          scene.position.y -= box.min.y
        }

        const root = new THREE.Group()
        const scale = model.modelScale ?? 1
        root.scale.set(scale, scale, scale)
        root.position.y = DEFAULT_MINIATURE_BASE_HEIGHT + (model.modelYOffset ?? 0)
        if (model.facingOffsetRad) {
          root.rotation.y = model.facingOffsetRad
        }
        root.add(scene)

        const controller =
          animations.length > 0
            ? new CharacterAnimationController(scene, animations, {
                defaultFadeSec: 0.14,
              })
            : null

        if (controller) {
          controller.transitionTo(animationState, { fadeInSec: 0 })
          controller.update(0)
          lastAnimStateRef.current = animationState
        }

        characterSceneRef.current = scene
        controllerRef.current = controller
        setLoadedRoot(root)
        onStatusChange?.('loaded')
        invalidate()
      })
      .catch(() => {
        if (cancelled) return
        setLoadedRoot(null)
        characterSceneRef.current = null
        controllerRef.current = null
        onStatusChange?.('fallback')
        invalidate()
      })

    return () => {
      cancelled = true
      if (controllerRef.current) {
        controllerRef.current.dispose()
        controllerRef.current = null
      }
      if (characterSceneRef.current) {
        clearAttachedEquipment(characterSceneRef.current)
        characterSceneRef.current = null
      }
      lastAnimStateRef.current = null
      setLoadedRoot(null)
    }
  }, [
    validUrl,
    validAnimUrl,
    model.modelUrl,
    model.modelScale,
    model.modelYOffset,
    model.facingOffsetRad,
    model.presentationNodes,
    model.baseNodeName,
    invalidate,
    onStatusChange,
  ])

  // 2. Transiciona animação esquelética conforme o estado visual derivado do domínio
  useEffect(() => {
    const controller = controllerRef.current
    if (!controller) return
    if (lastAnimStateRef.current === animationState) return

    lastAnimStateRef.current = animationState
    controller.transitionTo(animationState)
    if (reducedMotion) {
      controller.update(0)
    }
    invalidate()
  }, [animationState, reducedMotion, invalidate])

  // 3. Encaixa equipamentos reais nos ossos RightHand / LeftHand conforme inventário equipado
  const equippedKey = (equippedHandItemIds ?? []).join('|')
  useEffect(() => {
    const scene = characterSceneRef.current
    if (!scene || !loadedRoot) return

    let cancelled = false
    clearAttachedEquipment(scene)

    const items = equippedHandItemIds ?? []
    if (items.length === 0) {
      invalidate()
      return
    }

    const heroId = model.heroId ?? model.modelId.replace(/^preset-/, '')

    Promise.all(
      items.slice(0, 2).map(async (itemId, slotIndex) => {
        const assetEntry = getEquipmentAsset(itemId)
        if (!assetEntry) return
        const config = resolveEquipmentAttachment(
          heroId,
          assetEntry.id as EquipmentAssetId,
          slotIndex,
        )
        if (!config.visibleWhenEquipped) return
        try {
          const gltf = await loadGltfAsset(resolveAssetUrl(assetEntry.path))
          if (cancelled) return
          const clone = cloneSkinnedGltfScene(gltf)
          attachEquipmentToSkeleton(scene, clone, assetEntry.id, config)
        } catch {
          // Ignora silenciosamente item sem GLB carregável sem travar a miniatura
        }
      }),
    ).then(() => {
      if (!cancelled) invalidate()
    })

    return () => {
      cancelled = true
    }
  }, [loadedRoot, equippedKey, model.heroId, model.modelId, invalidate])

  // 4. Atualiza AnimationMixer em delta segundos (compatível com frameloop="demand")
  useFrame((_, delta) => {
    const controller = controllerRef.current
    if (!controller || reducedMotion) return
    if (!controller.isAnimating()) return

    controller.update(delta)
    const state = controller.getState()
    if (state !== 'DEAD') {
      invalidate()
    }
  })

  if (loadedRoot) {
    return (
      <group name={`survivor-gltf-${model.modelId}`}>
        {/* Base circular padronizada da mesa em Y = 0 (evita base duplicada com o GLB) */}
        <ProceduralSurvivorMesh
          model={model}
          flags={flags}
          pool={pool}
          damageFlash={damageFlash}
          baseOnly
        />
        <primitive object={loadedRoot} />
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
