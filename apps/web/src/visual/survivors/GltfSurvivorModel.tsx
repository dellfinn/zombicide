import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import * as animationsModule from '../animations'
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
import * as equipmentModule from '../equipment'
import {
  attachEquipmentToSkeleton,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
  resolveEquipmentAttachment,
  type EquipmentAttachmentConfig,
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

/**
 * Contrato compartilhado de posturas de equipamento (`EquipmentStance`).
 * Compatível estruturalmente com `../animations` (Agente 2).
 */
export type EquipmentStance =
  | 'unarmed'
  | 'sword_1h'
  | 'heavy_2h'
  | 'sword_shield'
  | 'bow'
  | 'crossbow'
  | 'magic'

export const EQUIPMENT_STANCE_LABELS: Readonly<Record<EquipmentStance, string>> = {
  unarmed: 'Desarmado',
  sword_1h: 'Espada 1M',
  heavy_2h: 'Arma Pesada 2M',
  sword_shield: 'Espada + Escudo',
  bow: 'Arco',
  crossbow: 'Besta',
  magic: 'Magia',
}

export interface EquipmentLoadoutEntry {
  readonly itemId: string
  readonly assetId: EquipmentAssetId
  readonly config: EquipmentAttachmentConfig
}

type AnimationControllerWithStance = CharacterAnimationController & {
  setStance?: (stance: EquipmentStance) => unknown
}

const SWORD_1H_ITEMS = new Set(['espada', 'espada-curta', 'adaga', 'machado'])
const HEAVY_2H_ITEMS = new Set(['martelo', 'machado-duplo'])
const BOW_ITEMS = new Set(['arco-curto', 'arco-longo'])
const CROSSBOW_ITEMS = new Set([
  'besta',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
])
const MAGIC_ITEMS = new Set([
  'grimorio',
  'grimorio-azul',
  'pergaminho',
  'tocha',
  'bilis-de-dragao',
])

/**
 * Deriva a postura ativa (`EquipmentStance`) a partir dos itens equipados nas mãos.
 * Usa `resolveEquipmentStance` de `../animations` quando disponível (Agente 2),
 * com fallback local compatível para builds isolados.
 */
export function resolveEquipmentStanceWithFallback(
  equippedItemIds: readonly string[] | undefined,
): EquipmentStance {
  const items = (equippedItemIds ?? [])
    .map((id) => {
      const trimmed = id.trim()
      if (!trimmed) return ''
      return getEquipmentAsset(trimmed)?.id ?? trimmed.toLowerCase()
    })
    .filter(Boolean)

  const externalFn = (
    animationsModule as unknown as {
      resolveEquipmentStance?: (ids: readonly string[]) => EquipmentStance
    }
  ).resolveEquipmentStance
  if (typeof externalFn === 'function') {
    return externalFn(items)
  }

  if (items.length === 0) return 'unarmed'
  if (items.some((id) => CROSSBOW_ITEMS.has(id))) return 'crossbow'
  if (items.some((id) => BOW_ITEMS.has(id))) return 'bow'
  if (items.some((id) => HEAVY_2H_ITEMS.has(id))) return 'heavy_2h'
  if (items.includes('escudo')) return 'sword_shield'
  if (items.some((id) => MAGIC_ITEMS.has(id))) return 'magic'
  if (items.some((id) => SWORD_1H_ITEMS.has(id))) return 'sword_1h'
  return 'unarmed'
}

/**
 * Resolve os encaixes ósseos de até 2 equipamentos equipados sem colisão na mesma mão.
 * Usa `resolveEquipmentLoadout` de `../equipment` quando disponível (Agente 3),
 * com fallback para `resolveEquipmentAttachment` + prevenção de colisão.
 */
export function resolveEquipmentLoadoutWithFallback(
  characterId: string,
  equippedItemIds: readonly string[] | undefined,
  stance: EquipmentStance,
): readonly EquipmentLoadoutEntry[] {
  const validItems = (equippedItemIds ?? []).filter(Boolean).slice(0, 2)
  if (validItems.length === 0) return []

  const mappedEntries: Array<{ readonly itemId: string; readonly assetId: EquipmentAssetId }> = []
  for (const itemId of validItems) {
    const assetEntry = getEquipmentAsset(itemId)
    if (!assetEntry) continue
    mappedEntries.push({ itemId, assetId: assetEntry.id as EquipmentAssetId })
  }
  if (mappedEntries.length === 0) return []

  const externalLoadoutFn = (
    equipmentModule as unknown as {
      resolveEquipmentLoadout?: (
        charId: string,
        ids: readonly EquipmentAssetId[],
        activeStance: EquipmentStance,
      ) => readonly {
        readonly equipmentId: EquipmentAssetId
        readonly slotIndex: number
        readonly config: EquipmentAttachmentConfig
      }[]
    }
  ).resolveEquipmentLoadout

  if (typeof externalLoadoutFn === 'function') {
    const resolved = externalLoadoutFn(
      characterId,
      mappedEntries.map((entry) => entry.assetId),
      stance,
    )
    if (Array.isArray(resolved)) {
      return resolved
        .filter((slot) => slot?.config?.visibleWhenEquipped !== false)
        .map((slot) => ({
          itemId: mappedEntries[slot.slotIndex]?.itemId ?? slot.equipmentId,
          assetId: slot.equipmentId,
          config: slot.config,
        }))
    }
  }

  const initial: EquipmentLoadoutEntry[] = []
  for (let slotIndex = 0; slotIndex < mappedEntries.length; slotIndex++) {
    const { itemId, assetId } = mappedEntries[slotIndex]
    const config = resolveEquipmentAttachment(characterId, assetId, slotIndex)
    if (!config.visibleWhenEquipped) continue
    initial.push({ itemId, assetId, config })
  }

  // Reserva ossos fixos primeiro (ex.: escudo -> LeftHand) para evitar que
  // combinações como ['escudo', 'espada'] ou ['adaga', 'adaga'] colidam na mesma mão.
  const occupiedHandBones = new Set<string>()
  for (const entry of initial) {
    if (entry.config.handedness === 'left' || entry.config.handedness === 'right') {
      occupiedHandBones.add(entry.config.boneName)
    }
  }

  return initial.map((entry) => {
    const { config } = entry
    if (config.handedness !== 'either') {
      return entry
    }
    let boneName = config.boneName
    if (occupiedHandBones.has(boneName)) {
      boneName = boneName === 'RightHand' ? 'LeftHand' : 'RightHand'
    }
    occupiedHandBones.add(boneName)
    if (boneName === config.boneName) {
      return entry
    }
    return {
      ...entry,
      config: { ...config, boneName },
    }
  })
}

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
 * sobre a base da mesa (Y = DEFAULT_MINIATURE_BASE_HEIGHT), deriva a postura ativa
 * (`EquipmentStance`), encaixa equipamentos reais nos ossos RightHand/LeftHand
 * sem colisão e atualiza o AnimationMixer sem recarregar a malha corporal.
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
  const controllerRef = useRef<AnimationControllerWithStance | null>(null)
  const lastAnimStateRef = useRef<VisualAnimationState | null>(null)
  const lastStanceRef = useRef<EquipmentStance | null>(null)

  const validUrl = isValidModelUrl(model.modelUrl) ? model.modelUrl!.trim() : null
  const validAnimUrl = isValidModelUrl(model.animationUrl)
    ? model.animationUrl!.trim()
    : undefined

  const equippedKey = (equippedHandItemIds ?? []).join('|')
  const activeStance = useMemo(
    () => resolveEquipmentStanceWithFallback(equippedHandItemIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [equippedKey],
  )

  // 1. Carrega malha clonada (SkeletonUtils.clone) + clipes de animação (sem depender de equippedHandItemIds)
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

        prepareCharacterGltfHierarchy(scene, {
          presentationNodes: model.presentationNodes,
          hideBaseNode: Boolean(model.baseNodeName),
          baseNodeName: model.baseNodeName,
        })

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

        const controller: AnimationControllerWithStance | null =
          animations.length > 0
            ? new CharacterAnimationController(scene, animations, {
                defaultFadeSec: 0.14,
              })
            : null

        if (controller) {
          if ('setStance' in controller && typeof controller.setStance === 'function') {
            controller.setStance(activeStance)
          }
          controller.transitionTo(animationState, { fadeInSec: 0 })
          controller.update(0)
          lastAnimStateRef.current = animationState
          lastStanceRef.current = activeStance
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
      lastStanceRef.current = null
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

  // 2. Atualiza postura ativa com cross-fade suave sem recarregar o GLB do corpo
  useEffect(() => {
    const controller = controllerRef.current
    if (!controller) return
    if (lastStanceRef.current === activeStance) return

    lastStanceRef.current = activeStance
    if ('setStance' in controller && typeof controller.setStance === 'function') {
      controller.setStance(activeStance)
    } else if (animationState === 'IDLE' || animationState === 'ATTACKING') {
      controller.transitionTo(animationState, { fadeInSec: 0.16 })
    }
    if (reducedMotion) {
      controller.update(0)
    }
    invalidate()
  }, [activeStance, animationState, reducedMotion, invalidate])

  // 3. Transiciona animação esquelética conforme o estado visual derivado do domínio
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

  // 4. Encaixa equipamentos reais nos ossos RightHand / LeftHand sem colisão
  useEffect(() => {
    const scene = characterSceneRef.current
    if (!scene || !loadedRoot) return

    let cancelled = false
    clearAttachedEquipment(scene)

    const heroId = model.heroId ?? model.modelId.replace(/^preset-/, '')
    const loadout = resolveEquipmentLoadoutWithFallback(
      heroId,
      equippedHandItemIds,
      activeStance,
    )

    if (loadout.length === 0) {
      invalidate()
      return
    }

    Promise.all(
      loadout.map(async (entry) => {
        const assetEntry = getEquipmentAsset(entry.assetId)
        if (!assetEntry) return
        try {
          const gltf = await loadGltfAsset(resolveAssetUrl(assetEntry.path))
          if (cancelled) return
          const clone = cloneSkinnedGltfScene(gltf)
          attachEquipmentToSkeleton(scene, clone, assetEntry.id, entry.config)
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
  }, [loadedRoot, equippedKey, activeStance, model.heroId, model.modelId, invalidate])

  // 5. Atualiza AnimationMixer em delta segundos (compatível com frameloop="demand")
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
      <group
        name={`survivor-gltf-${model.modelId}`}
        userData={{ equipmentStance: activeStance, equippedKey }}
      >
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
