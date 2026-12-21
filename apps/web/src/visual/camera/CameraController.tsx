import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState, type RefObject } from "react";
import { useCameraContextInternal } from "./CameraContext";
import { attachCameraDomListeners } from "./cameraDomInput";
import { createBoardCameraHandle } from "./cameraHandle";
import { CameraRuntime, type CameraRuntimeSync } from "./cameraRuntime";
import { clampCameraPose, computeFitBoardPose, resolveCameraConfig } from "./math";
import {
  computeShakeOffset,
  type BoardBounds,
  type BoardCameraHandle,
  type CameraConfig,
  type CameraPose,
} from "./types";

export { computeShakeOffset };

export interface CameraControllerProps {
  readonly boardBounds: BoardBounds;
  readonly config?: Partial<CameraConfig>;
  readonly controllerRef?: RefObject<BoardCameraHandle | null>;
  readonly onPoseChange?: (pose: CameraPose) => void;
  readonly onDragStateChange?: (isDragging: boolean) => void;
  readonly autoFitOnBoundsChange?: boolean;
  readonly autoFitOnResize?: boolean;
}

function useCameraSync(runtime: CameraRuntime, next: CameraRuntimeSync): void {
  const { bounds, viewport, config, onPoseChange, onDragStateChange, context, camera, invalidate } =
    next;

  useLayoutEffect(() => {
    runtime.sync({
      bounds,
      viewport,
      config,
      onPoseChange,
      onDragStateChange,
      context,
      camera,
      invalidate,
    });
  }, [
    runtime,
    bounds,
    viewport,
    config,
    onPoseChange,
    onDragStateChange,
    context,
    camera,
    invalidate,
  ]);

  useEffect(() => {
    runtime.recreateDragTracker(config.dragThresholdPx, config.dragCooldownMs);
  }, [runtime, config.dragThresholdPx, config.dragCooldownMs]);

  useEffect(() => {
    return () => {
      runtime.cancelTransition();
      runtime.clearShake();
    };
  }, [runtime]);
}

function useBoundsFitEffect(
  runtime: CameraRuntime,
  handle: BoardCameraHandle,
  boardBounds: BoardBounds,
  autoFitOnBoundsChange: boolean,
): void {
  const { width: boundsWidth, depth: boundsDepth } = boardBounds;
  const boundsCenterX = boardBounds.center[0];
  const boundsCenterZ = boardBounds.center[2];

  useEffect(() => {
    if (!runtime.mounted) return;
    if (autoFitOnBoundsChange) {
      handle.fitBoard(
        { width: boundsWidth, depth: boundsDepth, center: [boundsCenterX, 0, boundsCenterZ] },
        { durationMs: runtime.config.defaultTransitionDurationMs },
      );
    } else {
      runtime.commitPose(clampCameraPose(runtime.pose, runtime.getCurrentLimits()));
    }
  }, [
    runtime,
    handle,
    boundsWidth,
    boundsDepth,
    boundsCenterX,
    boundsCenterZ,
    autoFitOnBoundsChange,
  ]);
}

function useCameraControllerEffects(
  runtime: CameraRuntime,
  handle: BoardCameraHandle,
  boardBounds: BoardBounds,
  viewportW: number,
  viewportH: number,
  autoFitOnBoundsChange: boolean,
  autoFitOnResize: boolean,
): void {
  useLayoutEffect(() => {
    runtime.mountFit();
  }, [runtime]);

  useBoundsFitEffect(runtime, handle, boardBounds, autoFitOnBoundsChange);

  useEffect(() => {
    if (!runtime.mounted) return;
    if (autoFitOnResize) {
      const nextPose = computeFitBoardPose(
        runtime.bounds,
        { width: viewportW, height: viewportH },
        runtime.config,
        { polarAngle: runtime.pose.polarAngle, azimuthAngle: runtime.pose.azimuthAngle },
        { resetAngles: false },
      );
      runtime.cancelTransition();
      runtime.commitPose(nextPose);
    } else {
      runtime.commitPose(clampCameraPose(runtime.pose, runtime.getCurrentLimits()));
    }
  }, [runtime, viewportW, viewportH, autoFitOnResize]);
}

function useCameraThreeRuntime(
  boardBounds: BoardBounds,
  configOverrides: Partial<CameraConfig> | undefined,
  onPoseChange: ((pose: CameraPose) => void) | undefined,
  onDragStateChange: ((isDragging: boolean) => void) | undefined,
) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const context = useCameraContextInternal();
  const config = useMemo(() => resolveCameraConfig(configOverrides), [configOverrides]);
  const viewportW = Math.max(1, size.width);
  const viewportH = Math.max(1, size.height);
  const viewport = useMemo(() => ({ width: viewportW, height: viewportH }), [viewportW, viewportH]);
  const [runtime] = useState(
    () =>
      new CameraRuntime({
        bounds: boardBounds,
        viewport,
        config,
        onPoseChange,
        onDragStateChange,
        context,
        camera,
        invalidate,
      }),
  );
  const handle = useMemo(() => createBoardCameraHandle(runtime), [runtime]);
  useCameraSync(runtime, {
    bounds: boardBounds,
    viewport,
    config,
    onPoseChange,
    onDragStateChange,
    context,
    camera,
    invalidate,
  });
  return { gl, context, runtime, handle, viewportW, viewportH };
}

/**
 * Orthographic tactical board camera controller for React Three Fiber.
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
  const { gl, context, runtime, handle, viewportW, viewportH } = useCameraThreeRuntime(
    boardBounds,
    configOverrides,
    onPoseChange,
    onDragStateChange,
  );

  const registerController = context?.registerController;
  useEffect(() => {
    registerController?.(handle);
    if (controllerRef) controllerRef.current = handle;
    return () => {
      registerController?.(null);
      if (controllerRef && controllerRef.current === handle) controllerRef.current = null;
    };
  }, [registerController, controllerRef, handle]);

  useCameraControllerEffects(
    runtime,
    handle,
    boardBounds,
    viewportW,
    viewportH,
    autoFitOnBoundsChange,
    autoFitOnResize,
  );

  useEffect(() => attachCameraDomListeners(gl.domElement, runtime, handle), [gl, runtime, handle]);
  useFrame((_state, deltaSeconds) => {
    runtime.stepFrame(deltaSeconds);
  });

  return null;
}
