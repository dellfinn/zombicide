import * as THREE from 'three'
import {
  resolveClipNameForStance,
  resolveEquipmentStance,
  resolveWeaponClipName,
} from './stanceResolver.ts'
import {
  LOOPING_CLIP_NAMES,
  LOOPING_CLIP_PREFIXES,
  type EquipmentStance,
  type PlayAnimationOptions,
  type VisualAnimationState,
} from './types.ts'

export interface AnimationControllerOptions {
  readonly defaultFadeSec?: number
  readonly idlePhaseOffsetSec?: number
  readonly initialStance?: EquipmentStance
  readonly initialEquippedItemIds?: readonly string[]
}

function isLoopingClipName(clipKey: string): boolean {
  if (LOOPING_CLIP_NAMES.has(clipKey)) {
    return true
  }
  return LOOPING_CLIP_PREFIXES.some((prefix) => clipKey.startsWith(`${prefix}_`))
}

function normalizeItemList(items?: readonly string[] | null): readonly string[] {
  if (!items || items.length === 0) return []
  return items
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().toLowerCase())
}

function areItemListsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/**
 * Controlador esquelético individual por miniatura sobre `THREE.AnimationMixer`.
 * Suporta play, stop, pause, resume, fadeIn, fadeOut, crossFade, cancelamento,
 * velocidade configurável, retorno automático ao repouso, resolução orientada
 * a armamento e postura (`EquipmentStance`), fallback seguro sem clipe e
 * compatibilidade com `frameloop="demand"`.
 */
export class CharacterAnimationController {
  private readonly root: THREE.Object3D
  private readonly mixer: THREE.AnimationMixer
  private readonly clipsByName: Map<string, THREE.AnimationClip>
  private readonly actionsByName = new Map<string, THREE.AnimationAction>()
  private readonly defaultFadeSec: number
  private readonly idlePhaseOffsetSec: number

  private currentState: VisualAnimationState = 'IDLE'
  private currentStance: EquipmentStance
  private equippedItemIds: readonly string[]
  private currentClipName: string | null = null
  private currentAction: THREE.AnimationAction | null = null
  private paused = false
  private disposed = false
  private pendingOnComplete: (() => void) | null = null
  private pendingReturnToIdle = false
  private readonly finishedListener: (event: { action: THREE.AnimationAction }) => void

  constructor(
    root: THREE.Object3D,
    clips: readonly THREE.AnimationClip[],
    options: AnimationControllerOptions = {},
  ) {
    this.root = root
    this.mixer = new THREE.AnimationMixer(root)
    this.clipsByName = new Map()
    for (const clip of clips) {
      this.clipsByName.set(clip.name.toLowerCase(), clip)
    }
    this.defaultFadeSec = options.defaultFadeSec ?? 0.16
    this.idlePhaseOffsetSec = options.idlePhaseOffsetSec ?? 0
    this.equippedItemIds = normalizeItemList(options.initialEquippedItemIds)
    this.currentStance =
      options.initialStance ??
      (this.equippedItemIds.length > 0
        ? resolveEquipmentStance(this.equippedItemIds)
        : 'unarmed')

    this.finishedListener = (event) => {
      if (this.disposed) return
      if (this.currentAction && event.action === this.currentAction) {
        const cb = this.pendingOnComplete
        this.pendingOnComplete = null
        if (this.currentState === 'DYING') {
          this.currentState = 'DEAD'
        } else if (this.pendingReturnToIdle) {
          this.pendingReturnToIdle = false
          this.transitionTo('IDLE')
        }
        cb?.()
      }
    }
    this.mixer.addEventListener('finished', this.finishedListener)
  }

  getState(): VisualAnimationState {
    return this.currentState
  }

  getStance(): EquipmentStance {
    return this.currentStance
  }

  getEquippedItemIds(): readonly string[] {
    return this.equippedItemIds
  }

  setEquippedItems(
    equippedItemIds?: readonly string[] | null,
    options: { readonly fadeInSec?: number } = {},
  ): boolean {
    if (this.disposed) return false
    const normalized = normalizeItemList(equippedItemIds)
    const nextStance = resolveEquipmentStance(normalized)

    const itemsUnchanged = areItemListsEqual(this.equippedItemIds, normalized)
    const stanceUnchanged = nextStance === this.currentStance
    if (itemsUnchanged && stanceUnchanged) {
      return false
    }

    this.equippedItemIds = normalized
    this.currentStance = nextStance

    if (this.currentState === 'DYING' || this.currentState === 'DEAD') {
      return false
    }

    const isLoopingState =
      this.currentState === 'IDLE' ||
      this.currentState === 'WALKING' ||
      this.currentState === 'RUNNING'
    if (!isLoopingState) {
      return false
    }

    const nextClipName = this.resolveClipForState(this.currentState, nextStance)
    if (!nextClipName || nextClipName === this.currentClipName) {
      return false
    }

    const startTimeSec =
      this.idlePhaseOffsetSec > 0 ? this.idlePhaseOffsetSec : undefined

    return this.play(nextClipName, {
      loop: true,
      returnToIdle: false,
      fadeInSec: options.fadeInSec ?? this.defaultFadeSec,
      startTimeSec,
    })
  }

  setStance(
    stance: EquipmentStance,
    options: { readonly fadeInSec?: number } = {},
  ): boolean {
    if (this.disposed) return false
    if (stance === this.currentStance) return false

    this.currentStance = stance
    if (
      this.equippedItemIds.length > 0 &&
      resolveEquipmentStance(this.equippedItemIds) !== stance
    ) {
      this.equippedItemIds = []
    }

    if (this.currentState === 'DYING' || this.currentState === 'DEAD') {
      return false
    }

    const isLoopingState =
      this.currentState === 'IDLE' ||
      this.currentState === 'WALKING' ||
      this.currentState === 'RUNNING'
    if (!isLoopingState) {
      return false
    }

    const nextClipName = this.resolveClipForState(this.currentState, stance)
    if (!nextClipName || nextClipName === this.currentClipName) {
      return false
    }

    const startTimeSec =
      this.idlePhaseOffsetSec > 0 ? this.idlePhaseOffsetSec : undefined

    return this.play(nextClipName, {
      loop: true,
      returnToIdle: false,
      fadeInSec: options.fadeInSec ?? this.defaultFadeSec,
      startTimeSec,
    })
  }

  getCurrentClipName(): string | null {
    return this.currentClipName
  }

  hasClip(name: string): boolean {
    return this.clipsByName.has(name.toLowerCase())
  }

  isPaused(): boolean {
    return this.paused
  }

  isAnimating(): boolean {
    return !this.disposed && !this.paused && this.currentAction !== null
  }

  private getOrCreateAction(clipName: string): THREE.AnimationAction | null {
    const key = clipName.toLowerCase()
    const cached = this.actionsByName.get(key)
    if (cached) return cached
    const clip = this.clipsByName.get(key)
    if (!clip) return null
    const action = this.mixer.clipAction(clip)
    this.actionsByName.set(key, action)
    return action
  }

  private resolveClipForState(
    state: VisualAnimationState,
    stance: EquipmentStance = this.currentStance,
  ): string | null {
    if (this.equippedItemIds.length > 0 && stance === this.currentStance) {
      return resolveWeaponClipName(
        state,
        this.equippedItemIds,
        this.clipsByName.keys(),
      )
    }
    return resolveClipNameForStance(state, stance, this.clipsByName.keys())
  }

  play(clipName: string, options: PlayAnimationOptions = {}): boolean {
    if (this.disposed) return false
    const action = this.getOrCreateAction(clipName)
    if (!action) return false

    const key = clipName.toLowerCase()
    const shouldLoop = options.loop ?? isLoopingClipName(key)
    const speed = options.speed ?? 1
    const fadeSec = options.fadeInSec ?? this.defaultFadeSec

    this.pendingOnComplete = options.onComplete ?? null
    this.pendingReturnToIdle = options.returnToIdle ?? !shouldLoop

    action.enabled = true
    action.setEffectiveTimeScale(speed)
    action.setEffectiveWeight(1)
    if (shouldLoop) {
      action.setLoop(THREE.LoopRepeat, Infinity)
      action.clampWhenFinished = false
    } else {
      action.setLoop(THREE.LoopOnce, 1)
      action.clampWhenFinished = options.clampWhenFinished ?? true
    }

    const prev = this.currentAction
    action.reset()
    if (options.startTimeSec !== undefined && action.getClip().duration > 0) {
      action.time = options.startTimeSec % action.getClip().duration
    }

    if (prev && prev !== action && fadeSec > 0) {
      action.play()
      prev.crossFadeTo(action, fadeSec, false)
    } else {
      if (prev && prev !== action) {
        prev.stop()
      }
      if (fadeSec > 0) {
        action.fadeIn(fadeSec)
      }
      action.play()
    }

    this.currentAction = action
    this.currentClipName = key
    this.paused = false
    return true
  }

  transitionTo(
    state: VisualAnimationState,
    options: PlayAnimationOptions = {},
  ): boolean {
    if (this.disposed) return false
    this.currentState = state

    const clipName = this.resolveClipForState(state)
    if (!clipName) return false

    if (state === 'DEAD') {
      const ok = this.play(clipName, {
        loop: false,
        clampWhenFinished: true,
        returnToIdle: false,
        fadeInSec: 0,
        speed: 1,
      })
      if (ok && this.currentAction) {
        const dur = this.currentAction.getClip().duration
        this.currentAction.time = dur
        this.mixer.update(0)
      }
      return ok
    }

    const isLoopingState =
      state === 'IDLE' || state === 'WALKING' || state === 'RUNNING'
    const startTimeSec =
      options.startTimeSec ??
      (isLoopingState && this.idlePhaseOffsetSec > 0 ? this.idlePhaseOffsetSec : undefined)

    return this.play(clipName, {
      loop: options.loop ?? isLoopingState,
      clampWhenFinished: options.clampWhenFinished ?? state === 'DYING',
      returnToIdle: options.returnToIdle ?? (!isLoopingState && state !== 'DYING'),
      speed: options.speed ?? 1,
      fadeInSec: options.fadeInSec ?? this.defaultFadeSec,
      startTimeSec,
      onComplete: options.onComplete,
    })
  }

  crossFade(clipName: string, durationSec = this.defaultFadeSec): boolean {
    return this.play(clipName, { fadeInSec: durationSec })
  }

  fadeIn(durationSec = this.defaultFadeSec): void {
    this.currentAction?.fadeIn(durationSec)
  }

  fadeOut(durationSec = this.defaultFadeSec): void {
    this.currentAction?.fadeOut(durationSec)
  }

  pause(): void {
    this.paused = true
    if (this.currentAction) {
      this.currentAction.paused = true
    }
  }

  resume(): void {
    if (this.disposed) return
    this.paused = false
    if (this.currentAction) {
      this.currentAction.paused = false
    }
  }

  setSpeed(speed: number): void {
    this.mixer.timeScale = Math.max(0, speed)
  }

  cancel(): void {
    this.pendingOnComplete = null
    this.pendingReturnToIdle = false
    this.transitionTo('IDLE')
  }

  stop(): void {
    this.pendingOnComplete = null
    this.pendingReturnToIdle = false
    this.mixer.stopAllAction()
    this.currentAction = null
    this.currentClipName = null
    this.currentState = 'IDLE'
  }

  update(deltaSec: number): void {
    if (this.disposed || this.paused) return
    const clamped = Math.max(0, Math.min(deltaSec, 0.05))
    this.mixer.update(clamped)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.pendingOnComplete = null
    this.mixer.removeEventListener('finished', this.finishedListener)
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.root)
    this.actionsByName.clear()
    this.currentAction = null
    this.currentClipName = null
  }
}
