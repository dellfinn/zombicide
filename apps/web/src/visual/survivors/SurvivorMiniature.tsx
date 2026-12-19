import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { VisualAnimationState } from '../animations'
import {
  ANIMATION_DURATIONS_MS,
  DEFAULT_MINIATURE_BASE_RADIUS,
  DEFAULT_SURVIVOR_SCALE,
  MAX_CLICK_POINTER_DELTA,
} from './constants'
import { GltfSurvivorModel } from './GltfSurvivorModel'
import {
  createProceduralResourcePool,
  type ProceduralResourcePool,
} from './proceduralAssets'
import { SurvivorIndicators } from './SurvivorIndicators'
import type {
  ModelLoadStatus,
  SurvivorAnimationKind,
  SurvivorMiniatureProps,
  WorldVec3,
} from './types'
import {
  computeAnimationSample,
  resolveSurvivorVisualFlags,
} from './visualState'

export interface SurvivorMiniatureInternalProps extends SurvivorMiniatureProps {
  /** Pool compartilhado opcional fornecido por SurvivorGroup para reutilização de geometrias. */
  readonly resourcePool?: ProceduralResourcePool
  /** Altura da placa de nome (escalonada em zonas com múltiplos sobreviventes). */
  readonly labelHeight?: number
}

interface AnimationRuntime {
  kind: SurvivorAnimationKind
  eventId: string | null
  elapsedMs: number
  durationMs: number
  active: boolean
}

const POSITION_EPSILON = 0.004

/**
 * Miniatura 3D de um sobrevivente com base circular apoiada em Y = 0,
 * suporte prioritário a GLB/GLTF com animações esqueléticas, encaixe de armas,
 * deslocamento interpolado por caminho válido e fallback procedural.
 */
export function SurvivorMiniature({
  state,
  model,
  position,
  scale = DEFAULT_SURVIVOR_SCALE,
  labelMode = 'always',
  reducedMotion = false,
  moveLerpSpeed = 7.5,
  onSelect,
  onHoverChange,
  onModelStatusChange,
  resourcePool,
  labelHeight,
}: SurvivorMiniatureInternalProps) {
  const invalidate = useThree((threeState) => threeState.invalidate)

  const ownPool = useMemo(() => {
    if (resourcePool) return null
    return createProceduralResourcePool(
      model.baseRadius ?? DEFAULT_MINIATURE_BASE_RADIUS,
    )
  }, [resourcePool, model.baseRadius])

  useEffect(() => {
    return () => {
      ownPool?.dispose()
    }
  }, [ownPool])

  const activePool = resourcePool ?? ownPool!

  const [localHovered, setLocalHovered] = useState(false)
  const [damageFlash, setDamageFlash] = useState(0)
  const [isMoving, setIsMoving] = useState(false)

  const effectiveState = useMemo(
    () => ({
      ...state,
      isHovered: state.isHovered ?? localHovered,
    }),
    [state, localHovered],
  )

  const flags = useMemo(
    () => resolveSurvivorVisualFlags(effectiveState, model),
    [effectiveState, model],
  )

  const rootGroupRef = useRef<THREE.Group>(null)
  const bodyGroupRef = useRef<THREE.Group>(null)
  const currentPosRef = useRef<THREE.Vector3>(
    new THREE.Vector3(position[0], position[1], position[2]),
  )
  const waypointQueueRef = useRef<THREE.Vector3[]>([])
  const facingRef = useRef<number>(flags.facingRad)
  const initializedRef = useRef(false)
  const moveStartDistRef = useRef(0)
  const lastDamageFlashRef = useRef(0)
  const isMovingRef = useRef(false)

  const animRef = useRef<AnimationRuntime>({
    kind: flags.isDefeated ? 'defeated' : 'idle',
    eventId: null,
    elapsedMs: 0,
    durationMs: ANIMATION_DURATIONS_MS.move,
    active: false,
  })

  // Atualiza fila de waypoints (ou destino direto) quando a posição confirmada pelo domínio muda.
  useEffect(() => {
    const nextTarget = new THREE.Vector3(position[0], position[1], position[2])

    if (!initializedRef.current) {
      initializedRef.current = true
      currentPosRef.current.copy(nextTarget)
      waypointQueueRef.current = []
      if (rootGroupRef.current) {
        rootGroupRef.current.position.copy(nextTarget)
      }
      invalidate()
      return
    }

    const dist = currentPosRef.current.distanceTo(nextTarget)
    if (dist > POSITION_EPSILON) {
      moveStartDistRef.current = dist
      if (reducedMotion) {
        currentPosRef.current.copy(nextTarget)
        waypointQueueRef.current = []
        if (rootGroupRef.current) {
          rootGroupRef.current.position.copy(nextTarget)
        }
        if (isMovingRef.current) {
          isMovingRef.current = false
          setIsMoving(false)
        }
      } else {
        const intermediate: WorldVec3[] = state.pathWaypoints
          ? [...state.pathWaypoints]
          : []
        const queue = intermediate.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2]))
        const lastInQueue = queue[queue.length - 1]
        if (!lastInQueue || lastInQueue.distanceTo(nextTarget) > POSITION_EPSILON) {
          queue.push(nextTarget)
        }
        waypointQueueRef.current = queue
        if (!isMovingRef.current) {
          isMovingRef.current = true
          setIsMoving(true)
        }
      }
      invalidate()
    }
  }, [position, state.pathWaypoints, reducedMotion, invalidate])

  // Dispara animações puramente visuais a partir de eventos confirmados pelo domínio.
  useEffect(() => {
    const event = state.activeAnimation
    if (flags.isDefeated) {
      if (animRef.current.kind !== 'defeated') {
        animRef.current = {
          kind: 'defeated',
          eventId: `defeated-${state.entityId}`,
          elapsedMs: reducedMotion ? ANIMATION_DURATIONS_MS.defeated : 0,
          durationMs: ANIMATION_DURATIONS_MS.defeated,
          active: !reducedMotion,
        }
        invalidate()
      }
      return
    }

    if (event && event.id !== animRef.current.eventId) {
      const durationMs =
        event.durationMs ?? ANIMATION_DURATIONS_MS[event.kind] ?? 400
      animRef.current = {
        kind: event.kind,
        eventId: event.id,
        elapsedMs: reducedMotion ? durationMs : 0,
        durationMs: Math.max(80, durationMs),
        active: !reducedMotion,
      }
      invalidate()
    }
  }, [
    state.activeAnimation,
    state.entityId,
    flags.isDefeated,
    reducedMotion,
    invalidate,
  ])

  const targetFacingRad = useMemo(() => {
    const target = state.activeAnimation?.targetPosition
    if (target) {
      const dx = target[0] - position[0]
      const dz = target[2] - position[2]
      if (Math.hypot(dx, dz) > 0.01) {
        return Math.atan2(dx, dz)
      }
    }
    return flags.facingRad
  }, [state.activeAnimation, position, flags.facingRad])

  // Estado esquelético derivado do domínio e do deslocamento ativo
  const skeletalState: VisualAnimationState = useMemo(() => {
    if (flags.isDefeated) return 'DYING'
    if (isMoving) return 'WALKING'
    const kind = state.activeAnimation?.kind
    if (kind === 'attack') {
      return model.archetype === 'mage' ? 'CASTING' : 'ATTACKING'
    }
    if (kind === 'interact') return 'OPENING'
    if (kind === 'damage') return 'TAKING_DAMAGE'
    return 'IDLE'
  }, [flags.isDefeated, isMoving, state.activeAnimation?.kind, model.archetype])

  useFrame((_, delta) => {
    const root = rootGroupRef.current
    const body = bodyGroupRef.current
    if (!root || !body) return

    let needsNextFrame = false
    const clampedDelta = Math.min(delta, 0.05)

    // 1. Deslocamento real ao longo dos waypoints confirmados pelo motor
    const currentPos = currentPosRef.current
    const queue = waypointQueueRef.current
    if (queue.length > 0) {
      const waypoint = queue[0]!
      const dx = waypoint.x - currentPos.x
      const dz = waypoint.z - currentPos.z
      const dist = Math.hypot(dx, dz)

      if (dist > 0.02) {
        facingRef.current = Math.atan2(dx, dz)
      }

      const maxStep = Math.max(2.2, moveLerpSpeed) * clampedDelta
      if (dist <= maxStep || dist <= POSITION_EPSILON) {
        currentPos.copy(waypoint)
        queue.shift()
      } else {
        const ratio = maxStep / dist
        currentPos.x += dx * ratio
        currentPos.y += (waypoint.y - currentPos.y) * ratio
        currentPos.z += dz * ratio
      }

      if (queue.length > 0) {
        needsNextFrame = true
      } else if (isMovingRef.current) {
        isMovingRef.current = false
        setIsMoving(false)
      }
    }

    root.position.set(currentPos.x, currentPos.y, currentPos.z)

    // 2. Animação de evento (orientação e feedback visual)
    const anim = animRef.current
    let sample = computeAnimationSample(
      flags.isDefeated ? 'defeated' : 'idle',
      flags.isDefeated ? 1 : 0,
    )

    if (anim.active) {
      anim.elapsedMs += clampedDelta * 1000
      const progress = Math.min(1, anim.elapsedMs / anim.durationMs)
      sample = computeAnimationSample(anim.kind, progress)
      if (progress < 1) {
        needsNextFrame = true
      } else {
        anim.active = false
        if (anim.kind !== 'defeated') {
          sample = computeAnimationSample('idle', 0)
        }
      }
    } else if (flags.isDefeated) {
      sample = computeAnimationSample('defeated', 1)
    }

    const activeYaw = isMovingRef.current ? facingRef.current : targetFacingRad
    const totalYaw = activeYaw + sample.yawOffsetRad
    const isGltf = Boolean(model.modelUrl)

    // Para GLBs com esqueleto animado, evitamos inclinações procedurais artificiais que fariam o pé atravessar o chão
    body.position.set(0, isGltf ? 0 : sample.yOffset, 0)
    body.rotation.set(
      isGltf ? 0 : sample.pitchRad,
      totalYaw,
      isGltf ? 0 : sample.rollRad,
      'YXZ',
    )
    body.scale.set(1, isGltf ? 1 : sample.scaleY, 1)

    const nextFlash = Number(sample.damageFlash.toFixed(2))
    if (Math.abs(nextFlash - lastDamageFlashRef.current) >= 0.04) {
      lastDamageFlashRef.current = nextFlash
      setDamageFlash(nextFlash)
    }

    if (needsNextFrame) {
      invalidate()
    }
  })

  const handlePointerOver = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      setLocalHovered(true)
      onHoverChange?.(state.entityId, state.zoneId)
      invalidate()
    },
    [onHoverChange, state.entityId, state.zoneId, invalidate],
  )

  const handlePointerOut = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      setLocalHovered(false)
      onHoverChange?.(null, null)
      invalidate()
    },
    [onHoverChange, invalidate],
  )

  const handleClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      if (event.delta >= MAX_CLICK_POINTER_DELTA) return
      onSelect?.(state.entityId, state.zoneId)
    },
    [onSelect, state.entityId, state.zoneId],
  )

  const handleModelStatus = useCallback(
    (status: ModelLoadStatus) => {
      onModelStatusChange?.(state.entityId, status)
    },
    [onModelStatusChange, state.entityId],
  )

  const pulseFactor = state.isActiveTurn && !flags.isDefeated && !reducedMotion ? 0.5 : 0

  return (
    <group
      ref={rootGroupRef}
      name={`survivor-miniature-${state.entityId}`}
      scale={[scale, scale, scale]}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      <group ref={bodyGroupRef}>
        <GltfSurvivorModel
          model={model}
          flags={flags}
          pool={activePool}
          damageFlash={damageFlash}
          animationState={skeletalState}
          equippedHandItemIds={state.equippedHandItemIds}
          reducedMotion={reducedMotion}
          onStatusChange={handleModelStatus}
        />
      </group>

      <SurvivorIndicators
        state={effectiveState}
        flags={flags}
        pool={activePool}
        labelMode={labelMode}
        pulseFactor={pulseFactor}
        labelHeight={labelHeight}
      />
    </group>
  )
}
