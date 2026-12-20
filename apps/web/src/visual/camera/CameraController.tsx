import { useFrame, useThree } from '@react-three/fiber'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from 'react'
import * as THREE from 'three'
import { useCameraContextInternal } from './CameraContext'
import {
  computePinchState,
  createDragGestureTracker,
  isTypingElement,
  shouldIgnoreDomEvent,
} from './gestures'
import {
  arePosesNearlyEqual,
  clampCameraPose,
  clampNumber,
  computeCameraLimits,
  computeFitBoardPose,
  computeFocusEntityPose,
  computeFocusZonePose,
  computeResetCameraPose,
  interpolateCameraPose,
  resolveCameraConfig,
  screenDeltaToWorldPan,
  sphericalToCartesian,
} from './math'
import {
  computeShakeOffset,
  type BoardBounds,
  type BoardCameraHandle,
  type CameraConfig,
  type CameraLimits,
  type CameraPose,
  type CameraTransitionOptions,
  type EasingName,
  type FitBoardOptions,
  type FocusEntityOptions,
  type FocusZoneOptions,
  type PinchMetrics,
  type TouchPoint2D,
  type ViewportSize,
  type WorldVec3,
  type ZoneWorldBounds,
} from './types'

export { computeShakeOffset }

interface ActiveTransition {
  readonly from: CameraPose
  readonly to: CameraPose
  readonly durationMs: number
  readonly easing: EasingName
  elapsedMs: number
}

interface ActiveShake {
  intensity: number
  durationMs: number
  elapsedMs: number
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export interface CameraControllerProps {
  readonly boardBounds: BoardBounds
  readonly config?: Partial<CameraConfig>
  readonly controllerRef?: RefObject<BoardCameraHandle | null>
  readonly onPoseChange?: (pose: CameraPose) => void
  readonly onDragStateChange?: (isDragging: boolean) => void
  readonly autoFitOnBoundsChange?: boolean
  readonly autoFitOnResize?: boolean
}

function applyPoseToOrthographicCamera(
  camera: THREE.Camera,
  pose: CameraPose,
): void {
  const [x, y, z] = sphericalToCartesian(
    pose.target,
    pose.distance,
    pose.polarAngle,
    pose.azimuthAngle,
  )
  camera.position.set(x, y, z)
  camera.lookAt(pose.target[0], pose.target[1], pose.target[2])
  if (camera instanceof THREE.OrthographicCamera) {
    if (camera.zoom !== pose.zoom) {
      camera.zoom = pose.zoom
      camera.updateProjectionMatrix()
    }
  }
}

/**
 * Orthographic tactical board camera controller for React Three Fiber.
 *
 * Features:
 * - Top-down angled orthographic perspective with clamped polar angle (never inverts or clips Y = 0)
 * - Mouse pan (left drag), controlled orbit rotation (right / middle / shift+left drag), wheel zoom
 * - Touch 1-finger pan and 2-finger pinch-to-zoom + pan
 * - Optional keyboard shortcuts (Q/E rotate, R reset, F fit, +/- zoom)
 * - Strict click vs. drag separation so camera movement never causes accidental selection
 * - HTML overlay / HUD event isolation
 * - Native frameloop="demand" support (calls invalidate() only while animating or on input)
 */
export function CameraController({
  boardBounds,
  config: configOverrides,
  controllerRef,
  onPoseChange,
  onDragStateChange,
  autoFitOnBoundsChange = true,
  autoFitOnResize = true,
}: CameraControllerProps) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  const context = useCameraContextInternal()
  const config = useMemo(
    () => resolveCameraConfig(configOverrides),
    [configOverrides],
  )

  const boundsRef = useRef<BoardBounds>(boardBounds)
  boundsRef.current = boardBounds

  const viewportRef = useRef<ViewportSize>({
    width: Math.max(1, size.width),
    height: Math.max(1, size.height),
  })
  viewportRef.current = {
    width: Math.max(1, size.width),
    height: Math.max(1, size.height),
  }

  const configRef = useRef<CameraConfig>(config)
  configRef.current = config

  const onPoseChangeRef = useRef(onPoseChange)
  onPoseChangeRef.current = onPoseChange

  const onDragStateChangeRef = useRef(onDragStateChange)
  onDragStateChangeRef.current = onDragStateChange

  const contextRef = useRef(context)
  contextRef.current = context

  const initialPose = useMemo(
    () =>
      computeFitBoardPose(
        boardBounds,
        { width: Math.max(1, size.width), height: Math.max(1, size.height) },
        config,
        undefined,
        { resetAngles: true },
      ),
    // Computed once for initial ref seed; subsequent updates go through effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const poseRef = useRef<CameraPose>(initialPose)
  const transitionRef = useRef<ActiveTransition | null>(null)
  const shakeRef = useRef<ActiveShake | null>(null)
  const shakeAppliedRef = useRef(false)
  const dragTrackerRef = useRef(
    createDragGestureTracker({
      thresholdPx: config.dragThresholdPx,
      cooldownMs: config.dragCooldownMs,
    }),
  )
  const mountedRef = useRef(false)

  // Recreate tracker if threshold/cooldown config changes.
  useEffect(() => {
    dragTrackerRef.current = createDragGestureTracker({
      thresholdPx: config.dragThresholdPx,
      cooldownMs: config.dragCooldownMs,
    })
  }, [config.dragThresholdPx, config.dragCooldownMs])

  const getCurrentLimits = (
    bounds: BoardBounds = boundsRef.current,
    pose: CameraPose = poseRef.current,
  ): CameraLimits =>
    computeCameraLimits(
      bounds,
      viewportRef.current,
      configRef.current,
      pose.polarAngle,
      pose.azimuthAngle,
    )

  const commitPose = (nextPose: CameraPose): void => {
    poseRef.current = nextPose
    applyPoseToOrthographicCamera(camera, nextPose)
    invalidate()
    onPoseChangeRef.current?.(nextPose)
    contextRef.current?.notifyPoseChange(nextPose)
  }

  const cancelTransition = (): void => {
    if (transitionRef.current !== null) {
      transitionRef.current = null
      contextRef.current?.notifyAnimatingState(false)
    }
  }

  const startTransition = (
    targetPose: CameraPose,
    options?: CameraTransitionOptions,
  ): void => {
    const limits = getCurrentLimits(boundsRef.current, targetPose)
    const clampedTarget = clampCameraPose(targetPose, limits)
    const durationMs =
      options?.immediate === true
        ? 0
        : (options?.durationMs ?? configRef.current.defaultTransitionDurationMs)

    if (
      durationMs <= 0 ||
      arePosesNearlyEqual(poseRef.current, clampedTarget)
    ) {
      cancelTransition()
      commitPose(clampedTarget)
      return
    }

    transitionRef.current = {
      from: poseRef.current,
      to: clampedTarget,
      durationMs,
      easing: options?.easing ?? 'easeOutCubic',
      elapsedMs: 0,
    }
    contextRef.current?.notifyAnimatingState(true)
    invalidate()
  }

  const handle = useMemo<BoardCameraHandle>(
    () => ({
      focusEntity(position: WorldVec3, options?: FocusEntityOptions): void {
        const nextPose = computeFocusEntityPose(
          position,
          poseRef.current,
          boundsRef.current,
          viewportRef.current,
          options,
          configRef.current,
        )
        startTransition(nextPose, options)
      },

      focusZone(zoneBounds: ZoneWorldBounds, options?: FocusZoneOptions): void {
        const nextPose = computeFocusZonePose(
          zoneBounds,
          poseRef.current,
          boundsRef.current,
          viewportRef.current,
          options,
          configRef.current,
        )
        startTransition(nextPose, options)
      },

      resetCamera(options?: CameraTransitionOptions): void {
        const nextPose = computeResetCameraPose(
          boundsRef.current,
          viewportRef.current,
          configRef.current,
        )
        startTransition(nextPose, options)
      },

      fitBoard(customBounds?: BoardBounds, options?: FitBoardOptions): void {
        const targetBounds = customBounds ?? boundsRef.current
        if (customBounds) {
          boundsRef.current = customBounds
        }
        const nextPose = computeFitBoardPose(
          targetBounds,
          viewportRef.current,
          configRef.current,
          {
            polarAngle: poseRef.current.polarAngle,
            azimuthAngle: poseRef.current.azimuthAngle,
          },
          options,
        )
        startTransition(nextPose, options)
      },

      rotateBy(
        deltaAzimuthRad: number,
        options?: CameraTransitionOptions,
      ): void {
        if (!configRef.current.enableRotation) return
        const base = transitionRef.current?.to ?? poseRef.current
        const nextPose: CameraPose = {
          ...base,
          azimuthAngle: base.azimuthAngle + deltaAzimuthRad,
        }
        startTransition(nextPose, options)
      },

      rotateStep(
        direction: 'cw' | 'ccw',
        options?: CameraTransitionOptions,
      ): void {
        if (!configRef.current.enableRotation) return
        const step = configRef.current.rotationStepRadians
        const delta = direction === 'cw' ? -step : step
        this.rotateBy(delta, options)
      },

      setPolarAngle(
        polarRad: number,
        options?: CameraTransitionOptions,
      ): void {
        const base = transitionRef.current?.to ?? poseRef.current
        const limits = getCurrentLimits(boundsRef.current, base)
        const nextPose: CameraPose = {
          ...base,
          polarAngle: clampNumber(
            polarRad,
            limits.minPolarAngle,
            limits.maxPolarAngle,
          ),
        }
        startTransition(nextPose, options)
      },

      panBy(deltaX: number, deltaZ: number): void {
        if (!configRef.current.enablePan) return
        cancelTransition()
        const current = poseRef.current
        const limits = getCurrentLimits(boundsRef.current, current)
        const nextPose = clampCameraPose(
          {
            ...current,
            target: [current.target[0] + deltaX, 0, current.target[2] + deltaZ],
          },
          limits,
        )
        commitPose(nextPose)
      },

      zoomBy(factor: number, options?: CameraTransitionOptions): void {
        if (!configRef.current.enableZoom) return
        const base = transitionRef.current?.to ?? poseRef.current
        const limits = getCurrentLimits(boundsRef.current, base)
        const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1
        const nextPose = clampCameraPose(
          {
            ...base,
            zoom: base.zoom * safeFactor,
          },
          limits,
        )
        startTransition(nextPose, options)
      },

      setZoom(zoom: number, options?: CameraTransitionOptions): void {
        if (!configRef.current.enableZoom) return
        const base = transitionRef.current?.to ?? poseRef.current
        const limits = getCurrentLimits(boundsRef.current, base)
        const nextPose = clampCameraPose({ ...base, zoom }, limits)
        startTransition(nextPose, options)
      },

      shake(intensity: number = 0.08, durationMs: number = 180): void {
        if (
          prefersReducedMotion() ||
          !Number.isFinite(intensity) ||
          !Number.isFinite(durationMs) ||
          intensity <= 0 ||
          durationMs <= 0
        ) {
          return
        }
        const current = shakeRef.current
        if (current) {
          const remainingRatio = Math.max(0, 1 - current.elapsedMs / current.durationMs)
          const remainingIntensity = current.intensity * remainingRatio * remainingRatio
          if (remainingIntensity > intensity) {
            return
          }
        }
        shakeRef.current = {
          intensity,
          durationMs,
          elapsedMs: 0,
        }
        invalidate()
      },

      getPose(): CameraPose {
        return poseRef.current
      },

      getLimits(): CameraLimits {
        return getCurrentLimits()
      },

      wasDragGesture(nowMs?: number): boolean {
        return dragTrackerRef.current.wasDragGesture(nowMs)
      },

      shouldSuppressClick(nowMs?: number): boolean {
        return dragTrackerRef.current.shouldSuppressClick(nowMs)
      },

      isAnimating(): boolean {
        return transitionRef.current !== null
      },

      isDragging(): boolean {
        return dragTrackerRef.current.isDragging()
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [camera, invalidate],
  )

  const registerController = context?.registerController

  // Register handle with CameraProvider and optional imperative controllerRef.
  // Depend strictly on `registerController` (stable useCallback) instead of `context`,
  // because `context` changes whenever `isAnimating` or `lastPose` updates — depending
  // on `context` would run cleanup and immediately cancel every active transition.
  useEffect(() => {
    registerController?.(handle)
    if (controllerRef) {
      controllerRef.current = handle
    }
    return () => {
      cancelTransition()
      shakeRef.current = null
      shakeAppliedRef.current = false
      registerController?.(null)
      if (controllerRef && controllerRef.current === handle) {
        controllerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerController, controllerRef, handle])

  // Initial synchronous camera fit on mount.
  useLayoutEffect(() => {
    const pose = computeFitBoardPose(
      boundsRef.current,
      viewportRef.current,
      configRef.current,
      undefined,
      { resetAngles: true },
    )
    commitPose(pose)
    mountedRef.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera])

  // Adapt smoothly when boardBounds dimensions or center change.
  const boundsWidth = boardBounds.width
  const boundsDepth = boardBounds.depth
  const boundsCenterX = boardBounds.center[0]
  const boundsCenterZ = boardBounds.center[2]
  useEffect(() => {
    if (!mountedRef.current) return
    if (autoFitOnBoundsChange) {
      handle.fitBoard(
        {
          width: boundsWidth,
          depth: boundsDepth,
          center: [boundsCenterX, 0, boundsCenterZ],
        },
        { durationMs: configRef.current.defaultTransitionDurationMs },
      )
    } else {
      const limits = getCurrentLimits()
      commitPose(clampCameraPose(poseRef.current, limits))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    boundsWidth,
    boundsDepth,
    boundsCenterX,
    boundsCenterZ,
    autoFitOnBoundsChange,
  ])

  // Adapt to viewport resize (desktop/mobile orientation changes).
  useEffect(() => {
    if (!mountedRef.current) return
    if (autoFitOnResize) {
      const nextPose = computeFitBoardPose(
        boundsRef.current,
        { width: Math.max(1, size.width), height: Math.max(1, size.height) },
        configRef.current,
        {
          polarAngle: poseRef.current.polarAngle,
          azimuthAngle: poseRef.current.azimuthAngle,
        },
        { resetAngles: false },
      )
      cancelTransition()
      commitPose(nextPose)
    } else {
      const limits = getCurrentLimits()
      commitPose(clampCameraPose(poseRef.current, limits))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, autoFitOnResize])

  // Attach DOM pointer, touch-pinch, wheel, and keyboard listeners with clean teardown.
  useEffect(() => {
    const domElement = gl.domElement
    const previousTouchAction = domElement.style.touchAction
    domElement.style.touchAction = 'none'

    const activePointers = new Map<number, TouchPoint2D>()
    let interactionMode: 'none' | 'pan' | 'rotate' | 'pinch' = 'none'
    let primaryPointerId: number | null = null
    let lastPointerX = 0
    let lastPointerY = 0
    let lastPinch: PinchMetrics | null = null

    const updateDragNotification = (dragging: boolean): void => {
      onDragStateChangeRef.current?.(dragging)
      contextRef.current?.notifyDragState(dragging)
    }

    const onPointerDown = (event: PointerEvent): void => {
      if (shouldIgnoreDomEvent(event.target, domElement)) {
        return
      }

      activePointers.set(event.pointerId, {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      })

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values())
        lastPinch = computePinchState(pts[0], pts[1])
        interactionMode = 'pinch'
        cancelTransition()
        updateDragNotification(true)
        return
      }

      if (activePointers.size === 1) {
        primaryPointerId = event.pointerId
        lastPointerX = event.clientX
        lastPointerY = event.clientY
        dragTrackerRef.current.pointerDown(
          event.clientX,
          event.clientY,
          event.pointerId,
          performance.now(),
        )

        const isRotateGesture =
          event.button === 2 ||
          event.button === 1 ||
          (event.button === 0 && event.shiftKey)

        if (isRotateGesture && configRef.current.enableRotation) {
          interactionMode = 'rotate'
        } else if (event.button === 0 && configRef.current.enablePan) {
          interactionMode = 'pan'
        } else {
          interactionMode = 'none'
        }
      }
    }

    const onPointerMove = (event: PointerEvent): void => {
      if (!activePointers.has(event.pointerId)) {
        return
      }
      activePointers.set(event.pointerId, {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      })

      if (interactionMode === 'pinch' && activePointers.size >= 2) {
        const pts = Array.from(activePointers.values())
        const nextPinch = computePinchState(pts[0], pts[1])
        if (lastPinch && lastPinch.distance > 1) {
          cancelTransition()
          const current = poseRef.current
          let nextZoom = current.zoom
          if (configRef.current.enableZoom && nextPinch.distance > 1) {
            const scale = nextPinch.distance / lastPinch.distance
            nextZoom = current.zoom * scale
          }
          let nextTargetX = current.target[0]
          let nextTargetZ = current.target[2]
          if (configRef.current.enablePan) {
            const dx = nextPinch.centerX - lastPinch.centerX
            const dy = nextPinch.centerY - lastPinch.centerY
            const [panX, panZ] = screenDeltaToWorldPan(
              dx,
              dy,
              nextZoom,
              current.polarAngle,
              current.azimuthAngle,
            )
            nextTargetX += panX
            nextTargetZ += panZ
          }
          const limits = getCurrentLimits(boundsRef.current, current)
          commitPose(
            clampCameraPose(
              {
                ...current,
                zoom: nextZoom,
                target: [nextTargetX, 0, nextTargetZ],
              },
              limits,
            ),
          )
        }
        lastPinch = nextPinch
        return
      }

      if (event.pointerId !== primaryPointerId || interactionMode === 'none') {
        return
      }

      const dx = event.clientX - lastPointerX
      const dy = event.clientY - lastPointerY
      lastPointerX = event.clientX
      lastPointerY = event.clientY

      const isNowDragging = dragTrackerRef.current.pointerMove(
        event.clientX,
        event.clientY,
        event.pointerId,
      )
      if (!isNowDragging) {
        return
      }

      updateDragNotification(true)
      cancelTransition()

      const current = poseRef.current
      const limits = getCurrentLimits(boundsRef.current, current)

      if (interactionMode === 'pan' && configRef.current.enablePan) {
        const [panX, panZ] = screenDeltaToWorldPan(
          dx,
          dy,
          current.zoom,
          current.polarAngle,
          current.azimuthAngle,
        )
        commitPose(
          clampCameraPose(
            {
              ...current,
              target: [
                current.target[0] + panX,
                0,
                current.target[2] + panZ,
              ],
            },
            limits,
          ),
        )
      } else if (
        interactionMode === 'rotate' &&
        configRef.current.enableRotation
      ) {
        const sensitivity = configRef.current.rotateSensitivity
        const nextAzimuth = current.azimuthAngle - dx * sensitivity
        const nextPolar = current.polarAngle - dy * sensitivity
        commitPose(
          clampCameraPose(
            {
              ...current,
              azimuthAngle: nextAzimuth,
              polarAngle: nextPolar,
            },
            limits,
          ),
        )
      }
    }

    const finishPointer = (event: PointerEvent, cancelled: boolean): void => {
      if (!activePointers.has(event.pointerId)) {
        return
      }
      activePointers.delete(event.pointerId)

      if (cancelled) {
        dragTrackerRef.current.pointerCancel(event.pointerId, performance.now())
      } else {
        dragTrackerRef.current.pointerUp(event.pointerId, performance.now())
      }

      if (activePointers.size < 2) {
        lastPinch = null
      }

      if (activePointers.size === 0) {
        interactionMode = 'none'
        primaryPointerId = null
        updateDragNotification(false)
      } else if (activePointers.size === 1) {
        const remaining = Array.from(activePointers.values())[0]
        primaryPointerId = remaining.id
        lastPointerX = remaining.x
        lastPointerY = remaining.y
        interactionMode = configRef.current.enablePan ? 'pan' : 'none'
      }
    }

    const onPointerUp = (event: PointerEvent): void => {
      finishPointer(event, false)
    }

    const onPointerCancel = (event: PointerEvent): void => {
      finishPointer(event, true)
    }

    const onWheel = (event: WheelEvent): void => {
      if (
        !configRef.current.enableZoom ||
        shouldIgnoreDomEvent(event.target, domElement)
      ) {
        return
      }
      event.preventDefault()
      cancelTransition()

      const current = poseRef.current
      const limits = getCurrentLimits(boundsRef.current, current)
      const factor = Math.exp(
        -event.deltaY * configRef.current.zoomWheelSensitivity,
      )
      commitPose(
        clampCameraPose(
          {
            ...current,
            zoom: current.zoom * factor,
          },
          limits,
        ),
      )
    }

    const onContextMenu = (event: MouseEvent): void => {
      if (
        configRef.current.enableRotation &&
        !shouldIgnoreDomEvent(event.target, domElement)
      ) {
        event.preventDefault()
      }
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        !configRef.current.enableKeyboardShortcuts ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTypingElement(event.target)
      ) {
        return
      }

      const key = event.key.toLowerCase()
      if (key === 'q') {
        handle.rotateStep('ccw')
      } else if (key === 'e') {
        handle.rotateStep('cw')
      } else if (key === 'r') {
        handle.resetCamera()
      } else if (key === 'c') {
        handle.fitBoard()
      } else if (key === '+' || key === '=') {
        handle.zoomBy(1.2, { durationMs: 200 })
      } else if (key === '-') {
        handle.zoomBy(1 / 1.2, { durationMs: 200 })
      }
    }

    domElement.addEventListener('pointerdown', onPointerDown)
    domElement.addEventListener('wheel', onWheel, { passive: false })
    domElement.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      domElement.style.touchAction = previousTouchAction
      domElement.removeEventListener('pointerdown', onPointerDown)
      domElement.removeEventListener('wheel', onWheel)
      domElement.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('keydown', onKeyDown)
      activePointers.clear()
      dragTrackerRef.current.reset()
      cancelTransition()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, handle])

  // Drive smooth transitions & ephemeral micro camera shake in useFrame; only calls invalidate() while active.
  useFrame((_state, deltaSeconds) => {
    const active = transitionRef.current
    const activeShake = shakeRef.current
    if (!active && !activeShake) {
      return
    }
    const clampedDeltaMs = Math.min(deltaSeconds, 0.1) * 1000
    let shouldContinue = false

    if (active) {
      active.elapsedMs += clampedDeltaMs
      const progress =
        active.durationMs <= 0 ? 1 : Math.min(1, active.elapsedMs / active.durationMs)
      const nextPose = interpolateCameraPose(
        active.from,
        active.to,
        progress,
        active.easing,
      )
      commitPose(nextPose)

      if (progress >= 1) {
        transitionRef.current = null
        contextRef.current?.notifyAnimatingState(false)
      } else {
        shouldContinue = true
      }
    }

    if (activeShake) {
      if (prefersReducedMotion()) {
        shakeRef.current = null
        if (shakeAppliedRef.current) {
          applyPoseToOrthographicCamera(camera, poseRef.current)
          shakeAppliedRef.current = false
        }
      } else {
        activeShake.elapsedMs += clampedDeltaMs
        // Always anchor to the unmutated poseRef.current before applying ephemeral shake offset.
        applyPoseToOrthographicCamera(camera, poseRef.current)
        if (activeShake.elapsedMs >= activeShake.durationMs) {
          shakeRef.current = null
          shakeAppliedRef.current = false
        } else {
          const [ox, oy, oz] = computeShakeOffset(
            activeShake.elapsedMs,
            activeShake.durationMs,
            activeShake.intensity,
          )
          camera.position.x += ox
          camera.position.y += oy
          camera.position.z += oz
          shakeAppliedRef.current = true
          shouldContinue = true
        }
      }
    }

    if (shouldContinue) {
      invalidate()
    }
  })

  return null
}
