import type { DragGestureState, DragGestureTracker, PinchMetrics, TouchPoint2D } from "./types";

export interface DragGestureOptions {
  readonly thresholdPx?: number;
  readonly cooldownMs?: number;
}

class DragGestureTrackerImpl implements DragGestureTracker {
  private readonly thresholdPx: number;
  private readonly cooldownMs: number;
  private active = false;
  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private maxDistancePx = 0;
  private dragging = false;
  private lastGestureWasDrag = false;
  private lastDragEndMs = -Infinity;

  constructor(options?: DragGestureOptions) {
    this.thresholdPx = Math.max(1, options?.thresholdPx ?? 6);
    this.cooldownMs = Math.max(0, options?.cooldownMs ?? 120);
  }

  pointerDown(x: number, y: number, pointerId: number, _timestampMs?: number): void {
    this.active = true;
    this.activePointerId = pointerId;
    this.startX = x;
    this.startY = y;
    this.maxDistancePx = 0;
    this.dragging = false;
    this.lastGestureWasDrag = false;
  }

  pointerMove(x: number, y: number, pointerId: number): boolean {
    if (!this.active || this.activePointerId !== pointerId) {
      return this.dragging;
    }
    const dist = Math.hypot(x - this.startX, y - this.startY);
    if (dist > this.maxDistancePx) {
      this.maxDistancePx = dist;
    }
    if (!this.dragging && this.maxDistancePx >= this.thresholdPx) {
      this.dragging = true;
      this.lastGestureWasDrag = true;
    }
    return this.dragging;
  }

  pointerUp(pointerId: number, timestampMs: number = Date.now()): boolean {
    if (!this.active || this.activePointerId !== pointerId) {
      return this.lastGestureWasDrag;
    }
    const wasDrag = this.dragging;
    this.active = false;
    this.activePointerId = null;
    this.dragging = false;
    this.lastGestureWasDrag = wasDrag;
    if (wasDrag) {
      this.lastDragEndMs = timestampMs;
    }
    return wasDrag;
  }

  pointerCancel(pointerId?: number, timestampMs: number = Date.now()): void {
    if (pointerId !== undefined && this.activePointerId !== pointerId) {
      return;
    }
    if (this.dragging) {
      this.lastGestureWasDrag = true;
      this.lastDragEndMs = timestampMs;
    }
    this.active = false;
    this.activePointerId = null;
    this.dragging = false;
  }

  isDragging(): boolean {
    return this.dragging;
  }

  wasDragGesture(nowMs?: number): boolean {
    if (this.dragging) {
      return true;
    }
    if (!this.lastGestureWasDrag) {
      return false;
    }
    if (nowMs === undefined) {
      return true;
    }
    return nowMs - this.lastDragEndMs <= this.cooldownMs;
  }

  shouldSuppressClick(nowMs: number = Date.now()): boolean {
    return this.wasDragGesture(nowMs);
  }

  getState(): DragGestureState {
    return {
      active: this.active,
      dragging: this.dragging,
      lastGestureWasDrag: this.lastGestureWasDrag,
      lastDragEndMs: this.lastDragEndMs,
      maxDistancePx: this.maxDistancePx,
    };
  }

  reset(): void {
    this.active = false;
    this.activePointerId = null;
    this.startX = 0;
    this.startY = 0;
    this.maxDistancePx = 0;
    this.dragging = false;
    this.lastGestureWasDrag = false;
    this.lastDragEndMs = -Infinity;
  }
}

/**
 * Strict click vs. drag classifier.
 *
 * Tracks maximum Euclidean travel from pointerDown so that dragging away and
 * returning near the start point is still classified as a drag, preventing
 * accidental zone or miniature selection on pointerup/click.
 */
export function createDragGestureTracker(options?: DragGestureOptions): DragGestureTracker {
  return new DragGestureTrackerImpl(options);
}

/**
 * Computes centroid and distance between two active touch points for pinch-to-zoom and two-finger pan.
 */
export function computePinchState(first: TouchPoint2D, second: TouchPoint2D): PinchMetrics {
  return {
    centerX: (first.x + second.x) / 2,
    centerY: (first.y + second.y) / 2,
    distance: Math.hypot(second.x - first.x, second.y - first.y),
  };
}

export interface MinimalDomTarget {
  readonly tagName?: string;
  readonly isContentEditable?: boolean;
  readonly closest?: (selector: string) => unknown;
}

const INTERACTIVE_HTML_SELECTOR =
  'button, input, select, textarea, a, label, [role="button"], [role="slider"], [role="dialog"], [data-camera-ignore="true"]';

const TYPING_TAG_NAMES = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Ensures HTML overlay / HUD controls never interfere with 3D board camera controls.
 * Returns true when an event originated outside the WebGL canvas or inside an interactive HTML control.
 */
export function shouldIgnoreDomEvent(target: unknown, canvasElement: unknown): boolean {
  if (
    target === null ||
    target === undefined ||
    canvasElement === null ||
    canvasElement === undefined
  ) {
    return true;
  }
  if (target !== canvasElement) {
    return true;
  }
  const maybeEl = target as MinimalDomTarget;
  if (typeof maybeEl.closest === "function") {
    const interactiveAncestor = maybeEl.closest(INTERACTIVE_HTML_SELECTOR);
    if (interactiveAncestor !== null && interactiveAncestor !== undefined) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true when keyboard focus is inside a text input, select, textarea, or contentEditable element.
 */
export function isTypingElement(target: unknown): boolean {
  if (target === null || target === undefined || typeof target !== "object") {
    return false;
  }
  const maybeEl = target as MinimalDomTarget;
  if (maybeEl.isContentEditable === true) {
    return true;
  }
  if (typeof maybeEl.tagName === "string") {
    return TYPING_TAG_NAMES.has(maybeEl.tagName.toUpperCase());
  }
  return false;
}
