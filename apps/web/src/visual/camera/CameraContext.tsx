import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { DEFAULT_CAMERA_CONFIG } from './math'
import type {
  BoardBounds,
  BoardCameraHandle,
  CameraLimits,
  CameraPose,
  CameraTransitionOptions,
  FitBoardOptions,
  FocusEntityOptions,
  FocusZoneOptions,
  WorldVec3,
  ZoneWorldBounds,
} from './types'

const FALLBACK_POSE: CameraPose = Object.freeze({
  target: [0, 0, 0] as const,
  zoom: 1,
  polarAngle: DEFAULT_CAMERA_CONFIG.defaultPolarAngle,
  azimuthAngle: DEFAULT_CAMERA_CONFIG.defaultAzimuthAngle,
  distance: DEFAULT_CAMERA_CONFIG.defaultDistance,
})

const FALLBACK_LIMITS: CameraLimits = Object.freeze({
  minZoom: 0.5,
  maxZoom: 4,
  minPolarAngle: DEFAULT_CAMERA_CONFIG.minPolarAngle,
  maxPolarAngle: DEFAULT_CAMERA_CONFIG.maxPolarAngle,
  minX: -7.5,
  maxX: 7.5,
  minZ: -7.5,
  maxZ: 7.5,
})

export interface CameraContextInternalValue {
  readonly registerController: (handle: BoardCameraHandle | null) => void
  readonly notifyDragState: (dragging: boolean) => void
  readonly notifyAnimatingState: (animating: boolean) => void
  readonly notifyPoseChange: (pose: CameraPose) => void
  readonly getHandle: () => BoardCameraHandle | null
  readonly isReady: boolean
  readonly isDragging: boolean
  readonly isAnimating: boolean
  readonly lastPose: CameraPose
}

const CameraContext = createContext<CameraContextInternalValue | null>(null)

export interface CameraProviderProps {
  readonly children: ReactNode
}

/**
 * Provides scoped camera state and imperative controls to both 3D components inside <Canvas>
 * and HTML HUD overlays outside <Canvas>, with zero module-level mutable state.
 */
export function CameraProvider({ children }: CameraProviderProps) {
  const handleRef = useRef<BoardCameraHandle | null>(null)
  const [isReady, setIsReady] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [isAnimating, setIsAnimating] = useState(false)
  const [lastPose, setLastPose] = useState<CameraPose>(FALLBACK_POSE)

  const registerController = useCallback((handle: BoardCameraHandle | null) => {
    handleRef.current = handle
    setIsReady(handle !== null)
    if (handle !== null) {
      setLastPose(handle.getPose())
    } else {
      setIsDragging(false)
      setIsAnimating(false)
    }
  }, [])

  const notifyDragState = useCallback((dragging: boolean) => {
    setIsDragging((prev) => (prev === dragging ? prev : dragging))
  }, [])

  const notifyAnimatingState = useCallback((animating: boolean) => {
    setIsAnimating((prev) => (prev === animating ? prev : animating))
  }, [])

  const notifyPoseChange = useCallback((pose: CameraPose) => {
    setLastPose(pose)
  }, [])

  const getHandle = useCallback(() => handleRef.current, [])

  const value = useMemo<CameraContextInternalValue>(
    () => ({
      registerController,
      notifyDragState,
      notifyAnimatingState,
      notifyPoseChange,
      getHandle,
      isReady,
      isDragging,
      isAnimating,
      lastPose,
    }),
    [
      registerController,
      notifyDragState,
      notifyAnimatingState,
      notifyPoseChange,
      getHandle,
      isReady,
      isDragging,
      isAnimating,
      lastPose,
    ],
  )

  return <CameraContext.Provider value={value}>{children}</CameraContext.Provider>
}

export function useCameraContextInternal(): CameraContextInternalValue | null {
  return useContext(CameraContext)
}

export interface UseBoardCameraResult extends BoardCameraHandle {
  readonly isReady: boolean
  readonly dragging: boolean
  readonly animating: boolean
  readonly pose: CameraPose
  readonly handle: BoardCameraHandle | null
}

/**
 * Hook for controlling and observing the board camera from either React Three Fiber
 * scene components or surrounding HTML UI controls.
 */
export function useBoardCamera(): UseBoardCameraResult {
  const ctx = useContext(CameraContext)

  const focusEntityAction = useCallback(
    (position: WorldVec3, options?: FocusEntityOptions) => {
      ctx?.getHandle()?.focusEntity(position, options)
    },
    [ctx],
  )

  const focusZoneAction = useCallback(
    (bounds: ZoneWorldBounds, options?: FocusZoneOptions) => {
      ctx?.getHandle()?.focusZone(bounds, options)
    },
    [ctx],
  )

  const resetCameraAction = useCallback(
    (options?: CameraTransitionOptions) => {
      ctx?.getHandle()?.resetCamera(options)
    },
    [ctx],
  )

  const fitBoardAction = useCallback(
    (bounds?: BoardBounds, options?: FitBoardOptions) => {
      ctx?.getHandle()?.fitBoard(bounds, options)
    },
    [ctx],
  )

  const rotateByAction = useCallback(
    (deltaAzimuthRad: number, options?: CameraTransitionOptions) => {
      ctx?.getHandle()?.rotateBy(deltaAzimuthRad, options)
    },
    [ctx],
  )

  const rotateStepAction = useCallback(
    (direction: 'cw' | 'ccw', options?: CameraTransitionOptions) => {
      ctx?.getHandle()?.rotateStep(direction, options)
    },
    [ctx],
  )

  const setPolarAngleAction = useCallback(
    (polarRad: number, options?: CameraTransitionOptions) => {
      ctx?.getHandle()?.setPolarAngle(polarRad, options)
    },
    [ctx],
  )

  const panByAction = useCallback(
    (deltaX: number, deltaZ: number) => {
      ctx?.getHandle()?.panBy(deltaX, deltaZ)
    },
    [ctx],
  )

  const zoomByAction = useCallback(
    (factor: number, options?: CameraTransitionOptions) => {
      ctx?.getHandle()?.zoomBy(factor, options)
    },
    [ctx],
  )

  const setZoomAction = useCallback(
    (zoom: number, options?: CameraTransitionOptions) => {
      ctx?.getHandle()?.setZoom(zoom, options)
    },
    [ctx],
  )

  const shakeAction = useCallback(
    (intensity?: number, durationMs?: number) => {
      ctx?.getHandle()?.shake?.(intensity, durationMs)
    },
    [ctx],
  )

  const getPoseAction = useCallback((): CameraPose => {
    return ctx?.getHandle()?.getPose() ?? FALLBACK_POSE
  }, [ctx])

  const getLimitsAction = useCallback((): CameraLimits => {
    return ctx?.getHandle()?.getLimits() ?? FALLBACK_LIMITS
  }, [ctx])

  const wasDragGestureAction = useCallback(
    (nowMs?: number): boolean => {
      return ctx?.getHandle()?.wasDragGesture(nowMs) ?? false
    },
    [ctx],
  )

  const shouldSuppressClickAction = useCallback(
    (nowMs?: number): boolean => {
      return ctx?.getHandle()?.shouldSuppressClick(nowMs) ?? false
    },
    [ctx],
  )

  const isAnimatingAction = useCallback((): boolean => {
    return ctx?.getHandle()?.isAnimating() ?? false
  }, [ctx])

  const isDraggingAction = useCallback((): boolean => {
    return ctx?.getHandle()?.isDragging() ?? false
  }, [ctx])

  return useMemo<UseBoardCameraResult>(
    () => ({
      focusEntity: focusEntityAction,
      focusZone: focusZoneAction,
      resetCamera: resetCameraAction,
      fitBoard: fitBoardAction,
      rotateBy: rotateByAction,
      rotateStep: rotateStepAction,
      setPolarAngle: setPolarAngleAction,
      panBy: panByAction,
      zoomBy: zoomByAction,
      setZoom: setZoomAction,
      shake: shakeAction,
      getPose: getPoseAction,
      getLimits: getLimitsAction,
      wasDragGesture: wasDragGestureAction,
      shouldSuppressClick: shouldSuppressClickAction,
      isAnimating: isAnimatingAction,
      isDragging: isDraggingAction,
      isReady: ctx?.isReady ?? false,
      dragging: ctx?.isDragging ?? false,
      animating: ctx?.isAnimating ?? false,
      pose: ctx?.lastPose ?? FALLBACK_POSE,
      handle: ctx?.getHandle() ?? null,
    }),
    [
      focusEntityAction,
      focusZoneAction,
      resetCameraAction,
      fitBoardAction,
      rotateByAction,
      rotateStepAction,
      setPolarAngleAction,
      panByAction,
      zoomByAction,
      setZoomAction,
      shakeAction,
      getPoseAction,
      getLimitsAction,
      wasDragGestureAction,
      shouldSuppressClickAction,
      isAnimatingAction,
      isDraggingAction,
      ctx,
    ],
  )
}

/** Alias for `useBoardCamera` for ergonomic access from scene effects. */
export const useCamera = useBoardCamera
