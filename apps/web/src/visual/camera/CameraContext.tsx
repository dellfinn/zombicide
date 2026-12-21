import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_CAMERA_CONFIG } from "./math";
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
} from "./types";

const FALLBACK_POSE: CameraPose = Object.freeze({
  target: [0, 0, 0] as const,
  zoom: 1,
  polarAngle: DEFAULT_CAMERA_CONFIG.defaultPolarAngle,
  azimuthAngle: DEFAULT_CAMERA_CONFIG.defaultAzimuthAngle,
  distance: DEFAULT_CAMERA_CONFIG.defaultDistance,
});

const FALLBACK_LIMITS: CameraLimits = Object.freeze({
  minZoom: 0.5,
  maxZoom: 4,
  minPolarAngle: DEFAULT_CAMERA_CONFIG.minPolarAngle,
  maxPolarAngle: DEFAULT_CAMERA_CONFIG.maxPolarAngle,
  minX: -7.5,
  maxX: 7.5,
  minZ: -7.5,
  maxZ: 7.5,
});

export interface CameraContextInternalValue {
  readonly registerController: (handle: BoardCameraHandle | null) => void;
  readonly notifyDragState: (dragging: boolean) => void;
  readonly notifyAnimatingState: (animating: boolean) => void;
  readonly notifyPoseChange: (pose: CameraPose) => void;
  readonly getHandle: () => BoardCameraHandle | null;
  readonly isReady: boolean;
  readonly isDragging: boolean;
  readonly isAnimating: boolean;
  readonly lastPose: CameraPose;
}

const CameraContext = createContext<CameraContextInternalValue | null>(null);

export interface CameraProviderProps {
  readonly children: ReactNode;
}

function buildContextHandle(
  getHandle: (() => BoardCameraHandle | null) | undefined,
): BoardCameraHandle {
  const resolve = () => getHandle?.() ?? null;
  return {
    focusEntity: (position: WorldVec3, options?: FocusEntityOptions) => {
      resolve()?.focusEntity(position, options);
    },
    focusZone: (bounds: ZoneWorldBounds, options?: FocusZoneOptions) => {
      resolve()?.focusZone(bounds, options);
    },
    resetCamera: (options?: CameraTransitionOptions) => {
      resolve()?.resetCamera(options);
    },
    fitBoard: (bounds?: BoardBounds, options?: FitBoardOptions) => {
      resolve()?.fitBoard(bounds, options);
    },
    rotateBy: (deltaAzimuthRad: number, options?: CameraTransitionOptions) => {
      resolve()?.rotateBy(deltaAzimuthRad, options);
    },
    rotateStep: (direction: "cw" | "ccw", options?: CameraTransitionOptions) => {
      resolve()?.rotateStep(direction, options);
    },
    setPolarAngle: (polarRad: number, options?: CameraTransitionOptions) => {
      resolve()?.setPolarAngle(polarRad, options);
    },
    panBy: (deltaX: number, deltaZ: number) => {
      resolve()?.panBy(deltaX, deltaZ);
    },
    zoomBy: (factor: number, options?: CameraTransitionOptions) => {
      resolve()?.zoomBy(factor, options);
    },
    setZoom: (zoom: number, options?: CameraTransitionOptions) => {
      resolve()?.setZoom(zoom, options);
    },
    shake: (intensity?: number, durationMs?: number) => {
      resolve()?.shake?.(intensity, durationMs);
    },
    getPose: (): CameraPose => resolve()?.getPose() ?? FALLBACK_POSE,
    getLimits: (): CameraLimits => resolve()?.getLimits() ?? FALLBACK_LIMITS,
    wasDragGesture: (nowMs?: number): boolean => resolve()?.wasDragGesture(nowMs) ?? false,
    shouldSuppressClick: (nowMs?: number): boolean =>
      resolve()?.shouldSuppressClick(nowMs) ?? false,
    isAnimating: (): boolean => resolve()?.isAnimating() ?? false,
    isDragging: (): boolean => resolve()?.isDragging() ?? false,
  };
}

function useCameraProviderValue(): CameraContextInternalValue {
  const handleRef = useRef<BoardCameraHandle | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [lastPose, setLastPose] = useState<CameraPose>(FALLBACK_POSE);

  const registerController = useCallback((handle: BoardCameraHandle | null) => {
    handleRef.current = handle;
    setIsReady(handle !== null);
    if (handle !== null) setLastPose(handle.getPose());
    else {
      setIsDragging(false);
      setIsAnimating(false);
    }
  }, []);

  const notifyDragState = useCallback((d: boolean) => {
    setIsDragging((p) => (p === d ? p : d));
  }, []);
  const notifyAnimatingState = useCallback((a: boolean) => {
    setIsAnimating((p) => (p === a ? p : a));
  }, []);
  const getHandle = useCallback(() => handleRef.current, []);

  return useMemo(
    () => ({
      registerController,
      notifyDragState,
      notifyAnimatingState,
      notifyPoseChange: setLastPose,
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
      getHandle,
      isReady,
      isDragging,
      isAnimating,
      lastPose,
    ],
  );
}

/**
 * Provides scoped camera state and imperative controls to both 3D components inside <Canvas>
 * and HTML HUD overlays outside <Canvas>, with zero module-level mutable state.
 */
export function CameraProvider({ children }: CameraProviderProps) {
  const value = useCameraProviderValue();
  return <CameraContext.Provider value={value}>{children}</CameraContext.Provider>;
}

export function useCameraContextInternal(): CameraContextInternalValue | null {
  return useContext(CameraContext);
}

export interface UseBoardCameraResult extends BoardCameraHandle {
  readonly isReady: boolean;
  readonly dragging: boolean;
  readonly animating: boolean;
  readonly pose: CameraPose;
  readonly handle: BoardCameraHandle | null;
}

/**
 * Hook for controlling and observing the board camera from either React Three Fiber
 * scene components or surrounding HTML UI controls.
 */
export function useBoardCamera(): UseBoardCameraResult {
  const ctx = useContext(CameraContext);
  const getHandle = ctx?.getHandle;
  const actions = useMemo(() => buildContextHandle(getHandle), [getHandle]);

  return useMemo<UseBoardCameraResult>(
    () => ({
      ...actions,
      isReady: ctx?.isReady ?? false,
      dragging: ctx?.isDragging ?? false,
      animating: ctx?.isAnimating ?? false,
      pose: ctx?.lastPose ?? FALLBACK_POSE,
      handle: ctx?.getHandle() ?? null,
    }),
    [actions, ctx],
  );
}

/** Alias for `useBoardCamera` for ergonomic access from scene effects. */
export const useCamera = useBoardCamera;
