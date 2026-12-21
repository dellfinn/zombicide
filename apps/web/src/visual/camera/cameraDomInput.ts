import type { CameraRuntime } from "./cameraRuntime";
import { computePinchState, isTypingElement, shouldIgnoreDomEvent } from "./gestures";
import { clampCameraPose, screenDeltaToWorldPan } from "./math";
import type { BoardCameraHandle, PinchMetrics, TouchPoint2D } from "./types";

interface PointerSessionState {
  readonly activePointers: Map<number, TouchPoint2D>;
  interactionMode: "none" | "pan" | "rotate" | "pinch";
  primaryPointerId: number | null;
  lastPointerX: number;
  lastPointerY: number;
  lastPinch: PinchMetrics | null;
}

function applyPinchDelta(
  runtime: CameraRuntime,
  lastPinch: PinchMetrics,
  nextPinch: PinchMetrics,
): void {
  runtime.cancelTransition();
  const current = runtime.pose;
  let nextZoom = current.zoom;
  if (runtime.config.enableZoom && nextPinch.distance > 1) {
    nextZoom = current.zoom * (nextPinch.distance / lastPinch.distance);
  }
  let nextTargetX = current.target[0];
  let nextTargetZ = current.target[2];
  if (runtime.config.enablePan) {
    const dx = nextPinch.centerX - lastPinch.centerX;
    const dy = nextPinch.centerY - lastPinch.centerY;
    const [panX, panZ] = screenDeltaToWorldPan(
      dx,
      dy,
      nextZoom,
      current.polarAngle,
      current.azimuthAngle,
    );
    nextTargetX += panX;
    nextTargetZ += panZ;
  }
  const limits = runtime.getCurrentLimits(runtime.bounds, current);
  runtime.commitPose(
    clampCameraPose({ ...current, zoom: nextZoom, target: [nextTargetX, 0, nextTargetZ] }, limits),
  );
}

function applyPrimaryDrag(
  runtime: CameraRuntime,
  mode: "pan" | "rotate",
  dx: number,
  dy: number,
): void {
  const current = runtime.pose;
  const limits = runtime.getCurrentLimits(runtime.bounds, current);
  if (mode === "pan" && runtime.config.enablePan) {
    const [panX, panZ] = screenDeltaToWorldPan(
      dx,
      dy,
      current.zoom,
      current.polarAngle,
      current.azimuthAngle,
    );
    runtime.commitPose(
      clampCameraPose(
        { ...current, target: [current.target[0] + panX, 0, current.target[2] + panZ] },
        limits,
      ),
    );
  } else if (mode === "rotate" && runtime.config.enableRotation) {
    const sensitivity = runtime.config.rotateSensitivity;
    runtime.commitPose(
      clampCameraPose(
        {
          ...current,
          azimuthAngle: current.azimuthAngle - dx * sensitivity,
          polarAngle: current.polarAngle - dy * sensitivity,
        },
        limits,
      ),
    );
  }
}

function handlePointerDown(
  event: PointerEvent,
  domElement: HTMLElement,
  runtime: CameraRuntime,
  state: PointerSessionState,
): void {
  if (shouldIgnoreDomEvent(event.target, domElement)) return;
  state.activePointers.set(event.pointerId, {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
  });
  if (state.activePointers.size === 2) {
    const pts = Array.from(state.activePointers.values());
    state.lastPinch = computePinchState(pts[0], pts[1]);
    state.interactionMode = "pinch";
    runtime.cancelTransition();
    runtime.notifyDrag(true);
    return;
  }
  if (state.activePointers.size === 1) {
    state.primaryPointerId = event.pointerId;
    state.lastPointerX = event.clientX;
    state.lastPointerY = event.clientY;
    runtime.dragTracker.pointerDown(
      event.clientX,
      event.clientY,
      event.pointerId,
      performance.now(),
    );
    const isRotateGesture =
      event.button === 2 || event.button === 1 || (event.button === 0 && event.shiftKey);
    if (isRotateGesture && runtime.config.enableRotation) {
      state.interactionMode = "rotate";
    } else if (event.button === 0 && runtime.config.enablePan) {
      state.interactionMode = "pan";
    } else {
      state.interactionMode = "none";
    }
  }
}

function handlePointerMove(
  event: PointerEvent,
  runtime: CameraRuntime,
  state: PointerSessionState,
): void {
  if (!state.activePointers.has(event.pointerId)) return;
  state.activePointers.set(event.pointerId, {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
  });
  if (state.interactionMode === "pinch" && state.activePointers.size >= 2) {
    const pts = Array.from(state.activePointers.values());
    const nextPinch = computePinchState(pts[0], pts[1]);
    if (state.lastPinch && state.lastPinch.distance > 1) {
      applyPinchDelta(runtime, state.lastPinch, nextPinch);
    }
    state.lastPinch = nextPinch;
    return;
  }
  if (
    event.pointerId !== state.primaryPointerId ||
    state.interactionMode === "none" ||
    state.interactionMode === "pinch"
  ) {
    return;
  }
  const dx = event.clientX - state.lastPointerX;
  const dy = event.clientY - state.lastPointerY;
  state.lastPointerX = event.clientX;
  state.lastPointerY = event.clientY;
  if (!runtime.dragTracker.pointerMove(event.clientX, event.clientY, event.pointerId)) {
    return;
  }
  runtime.notifyDrag(true);
  runtime.cancelTransition();
  applyPrimaryDrag(runtime, state.interactionMode, dx, dy);
}

function finishPointer(
  event: PointerEvent,
  cancelled: boolean,
  runtime: CameraRuntime,
  state: PointerSessionState,
): void {
  if (!state.activePointers.has(event.pointerId)) return;
  state.activePointers.delete(event.pointerId);
  if (cancelled) {
    runtime.dragTracker.pointerCancel(event.pointerId, performance.now());
  } else {
    runtime.dragTracker.pointerUp(event.pointerId, performance.now());
  }
  if (state.activePointers.size < 2) {
    state.lastPinch = null;
  }
  if (state.activePointers.size === 0) {
    state.interactionMode = "none";
    state.primaryPointerId = null;
    runtime.notifyDrag(false);
  } else if (state.activePointers.size === 1) {
    const remaining = Array.from(state.activePointers.values())[0];
    state.primaryPointerId = remaining.id;
    state.lastPointerX = remaining.x;
    state.lastPointerY = remaining.y;
    state.interactionMode = runtime.config.enablePan ? "pan" : "none";
  }
}

function handleCameraKeyDown(
  event: KeyboardEvent,
  runtime: CameraRuntime,
  handle: BoardCameraHandle,
): void {
  if (
    !runtime.config.enableKeyboardShortcuts ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    isTypingElement(event.target)
  ) {
    return;
  }
  const key = event.key.toLowerCase();
  if (key === "q") handle.rotateStep("ccw");
  else if (key === "e") handle.rotateStep("cw");
  else if (key === "r") handle.resetCamera();
  else if (key === "c") handle.fitBoard();
  else if (key === "+" || key === "=") handle.zoomBy(1.2, { durationMs: 200 });
  else if (key === "-") handle.zoomBy(1 / 1.2, { durationMs: 200 });
}

function handleWheelZoom(event: WheelEvent, domElement: HTMLElement, runtime: CameraRuntime): void {
  if (!runtime.config.enableZoom || shouldIgnoreDomEvent(event.target, domElement)) return;
  event.preventDefault();
  runtime.cancelTransition();
  const current = runtime.pose;
  const limits = runtime.getCurrentLimits(runtime.bounds, current);
  const factor = Math.exp(-event.deltaY * runtime.config.zoomWheelSensitivity);
  runtime.commitPose(clampCameraPose({ ...current, zoom: current.zoom * factor }, limits));
}

function bindDomListeners(
  domElement: HTMLElement,
  h: {
    readonly onPointerDown: (e: PointerEvent) => void;
    readonly onPointerMove: (e: PointerEvent) => void;
    readonly onPointerUp: (e: PointerEvent) => void;
    readonly onPointerCancel: (e: PointerEvent) => void;
    readonly onKeyDown: (e: KeyboardEvent) => void;
    readonly onWheel: (e: WheelEvent) => void;
    readonly onContextMenu: (e: MouseEvent) => void;
  },
): () => void {
  domElement.addEventListener("pointerdown", h.onPointerDown);
  domElement.addEventListener("wheel", h.onWheel, { passive: false });
  domElement.addEventListener("contextmenu", h.onContextMenu);
  window.addEventListener("pointermove", h.onPointerMove);
  window.addEventListener("pointerup", h.onPointerUp);
  window.addEventListener("pointercancel", h.onPointerCancel);
  window.addEventListener("keydown", h.onKeyDown);
  return () => {
    domElement.removeEventListener("pointerdown", h.onPointerDown);
    domElement.removeEventListener("wheel", h.onWheel);
    domElement.removeEventListener("contextmenu", h.onContextMenu);
    window.removeEventListener("pointermove", h.onPointerMove);
    window.removeEventListener("pointerup", h.onPointerUp);
    window.removeEventListener("pointercancel", h.onPointerCancel);
    window.removeEventListener("keydown", h.onKeyDown);
  };
}

export function attachCameraDomListeners(
  domElement: HTMLElement,
  runtime: CameraRuntime,
  handle: BoardCameraHandle,
): () => void {
  const previousTouchAction = domElement.style.touchAction;
  domElement.style.touchAction = "none";
  const state: PointerSessionState = {
    activePointers: new Map<number, TouchPoint2D>(),
    interactionMode: "none",
    primaryPointerId: null,
    lastPointerX: 0,
    lastPointerY: 0,
    lastPinch: null,
  };
  const unbind = bindDomListeners(domElement, {
    onPointerDown: (e) => {
      handlePointerDown(e, domElement, runtime, state);
    },
    onPointerMove: (e) => {
      handlePointerMove(e, runtime, state);
    },
    onPointerUp: (e) => {
      finishPointer(e, false, runtime, state);
    },
    onPointerCancel: (e) => {
      finishPointer(e, true, runtime, state);
    },
    onKeyDown: (e) => {
      handleCameraKeyDown(e, runtime, handle);
    },
    onWheel: (e) => {
      handleWheelZoom(e, domElement, runtime);
    },
    onContextMenu: (e) => {
      if (runtime.config.enableRotation && !shouldIgnoreDomEvent(e.target, domElement)) {
        e.preventDefault();
      }
    },
  });
  return () => {
    domElement.style.touchAction = previousTouchAction;
    unbind();
    state.activePointers.clear();
    runtime.dragTracker.reset();
    runtime.cancelTransition();
  };
}
