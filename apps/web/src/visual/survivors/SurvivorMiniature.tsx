import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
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
} from './types'
import {
  computeAnimationSample,
  resolveSurvivorVisualFlags,
} from './visualState'

export interface SurvivorMiniatureInternalProps extends SurvivorMiniatureProps {
  /** Pool compartilhado opcional fornecido por SurvivorGroup para reutilização de geometrias. */
  readonly resourcePool?: ProceduralResourcePool
}

interface AnimationRuntime {
  kind: SurvivorAnimationKind
  eventId: string | null
  elapsedMs: number
  durationMs: number
  active: boolean
}

const POSITION_EPSILON = 0.002

/**
 * Miniatura 3D de um sobrevivente com base circular apoiada em Y = 0,
 * suporte prioritário a GLB/GLTF com fallback procedural, indicadores de estado
 * e animações puramente visuais compatíveis com frameloop="demand".
 */
export function SurvivorMiniature({
  state,
  model,
  position,
  scale = DEFAULT_SURVIVOR_SCALE,
  labelMode = 'always',
  reducedMotion = false,
  moveLerpSpeed = 10,
  onSelect,
  onHoverChange,
  onModelStatusChange,
  resourcePool,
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
  const targetPosRef = useRef<THREE.Vector3>(
    new THREE.Vector3(position[0], position[1], position[2]),
  )
  const initializedRef = useRef(false)
  const moveStartDistRef = useRef(0)
  const lastDamageFlashRef = useRef(0)

  const animRef = useRef<AnimationRuntime>({
    kind: flags.isDefeated ? 'defeated' : 'idle',
    eventId: null,
    elapsedMs: 0,
    durationMs: ANIMATION_DURATIONS_MS.move,
    active: false,
  })

  // Atualiza alvo de deslocamento quando a posição confirmada pelo domínio muda.
  useEffect(() => {
    const nextX = position[0]
    const nextY = position[1]
    const nextZ = position[2]

    if (!initializedRef.current) {
      initializedRef.current = true
      currentPosRef.current.set(nextX, nextY, nextZ)
      targetPosRef.current.set(nextX, nextY, nextZ)
      if (rootGroupRef.current) {
        rootGroupRef.current.position.set(nextX, nextY, nextZ)
      }
      invalidate()
      return
    }

    targetPosRef.current.set(nextX, nextY, nextZ)
    const dist = currentPosRef.current.distanceTo(targetPosRef.current)
    if (dist > POSITION_EPSILON) {
      moveStartDistRef.current = dist
      if (reducedMotion) {
        currentPosRef.current.copy(targetPosRef.current)
        if (rootGroupRef.current) {
          rootGroupRef.current.position.copy(targetPosRef.current)
        }
      }
      invalidate()
    }
  }, [position, reducedMotion, invalidate])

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

  // Calcula orientação para o alvo quando houver animação direcional (ataque/interação).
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

  useFrame((_, delta) => {
    const root = rootGroupRef.current
    const body = bodyGroupRef.current
    if (!root || !body) return

    let needsNextFrame = false

    // 1. Interpolação suave de deslocamento entre zonas confirmadas
    const currentPos = currentPosRef.current
    const targetPos = targetPosRef.current
    const remainingDist = currentPos.distanceTo(targetPos)

    let moveHopY = 0
    let movePitch = 0
    let moveRoll = 0

    if (remainingDist > POSITION_EPSILON) {
      const step = 1 - Math.exp(-Math.max(1, moveLerpSpeed) * Math.min(delta, 0.1))
      currentPos.lerp(targetPos, step)
      const total = Math.max(moveStartDistRef.current, POSITION_EPSILON)
      const moveProgress = Math.max(0, Math.min(1, 1 - remainingDist / total))
      const moveSample = computeAnimationSample('move', moveProgress)
      moveHopY = moveSample.yOffset
      movePitch = moveSample.pitchRad
      moveRoll = moveSample.rollRad
      needsNextFrame = true
    } else if (remainingDist > 0) {
      currentPos.copy(targetPos)
    }

    root.position.set(currentPos.x, currentPos.y, currentPos.z)

    // 2. Animação de evento (ataque, interação, dano, derrotado)
    const anim = animRef.current
    let sample = computeAnimationSample(
      flags.isDefeated ? 'defeated' : 'idle',
      flags.isDefeated ? 1 : 0,
    )

    if (anim.active) {
      anim.elapsedMs += Math.min(delta, 0.1) * 1000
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

    const totalYaw = targetFacingRad + sample.yawOffsetRad
    const forwardX = Math.sin(totalYaw) * sample.forwardOffset
    const forwardZ = Math.cos(totalYaw) * sample.forwardOffset

    body.position.set(forwardX, moveHopY + sample.yOffset, forwardZ)
    body.rotation.set(
      movePitch + sample.pitchRad,
      totalYaw,
      moveRoll + sample.rollRad,
      'YXZ',
    )
    body.scale.set(1, sample.scaleY, 1)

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
          onStatusChange={handleModelStatus}
        />
      </group>

      <SurvivorIndicators
        state={effectiveState}
        flags={flags}
        pool={activePool}
        labelMode={labelMode}
        pulseFactor={pulseFactor}
      />
    </group>
  )
}
