import type {
  DragGestureState,
  DragGestureTracker,
  PinchMetrics,
  TouchPoint2D,
} from './types'

export interface DragGestureOptions {
  readonly thresholdPx?: number
  readonly cooldownMs?: number
}

/**
 * Strict click vs. drag classifier.
 *
 * Tracks maximum Euclidean travel from pointerDown so that dragging away and
 * returning near the start point is still classified as a drag, preventing
 * accidental zone or miniature selection on pointerup/click.
 */
export function createDragGestureTracker(
  options?: DragGestureOptions,
): DragGestureTracker {
  const thresholdPx = Math.max(1, options?.thresholdPx ?? 6)
  const cooldownMs = Math.max(0, options?.cooldownMs ?? 120)

  let active = false
  let activePointerId: number | null = null
  let startX = 0
  let startY = 0
  let maxDistancePx = 0
  let dragging = false
  let lastGestureWasDrag = false
  let lastDragEndMs = -Infinity

  return {
    pointerDown(x: number, y: number, pointerId: number, _timestampMs?: number): void {
      active = true
      activePointerId = pointerId
      startX = x
      startY = y
      maxDistancePx = 0
      dragging = false
      lastGestureWasDrag = false
    },

    pointerMove(x: number, y: number, pointerId: number): boolean {
      if (!active || activePointerId !== pointerId) {
        return dragging
      }
      const dist = Math.hypot(x - startX, y - startY)
      if (dist > maxDistancePx) {
        maxDistancePx = dist
      }
      if (!dragging && maxDistancePx >= thresholdPx) {
        dragging = true
        lastGestureWasDrag = true
      }
      return dragging
    },

    pointerUp(pointerId: number, timestampMs: number = Date.now()): boolean {
      if (!active || activePointerId !== pointerId) {
        return lastGestureWasDrag
      }
      const wasDrag = dragging
      active = false
      activePointerId = null
      dragging = false
      lastGestureWasDrag = wasDrag
      if (wasDrag) {
        lastDragEndMs = timestampMs
      }
      return wasDrag
    },

    pointerCancel(pointerId?: number, timestampMs: number = Date.now()): void {
      if (pointerId !== undefined && activePointerId !== pointerId) {
        return
      }
      if (dragging) {
        lastGestureWasDrag = true
        lastDragEndMs = timestampMs
      }
      active = false
      activePointerId = null
      dragging = false
    },

    isDragging(): boolean {
      return dragging
    },

    wasDragGesture(nowMs?: number): boolean {
      if (dragging) {
        return true
      }
      if (!lastGestureWasDrag) {
        return false
      }
      if (nowMs === undefined) {
        return true
      }
      return nowMs - lastDragEndMs <= cooldownMs
    },

    shouldSuppressClick(nowMs: number = Date.now()): boolean {
      return this.wasDragGesture(nowMs)
    },

    getState(): DragGestureState {
      return {
        active,
        dragging,
        lastGestureWasDrag,
        lastDragEndMs,
        maxDistancePx,
      }
    },

    reset(): void {
      active = false
      activePointerId = null
      startX = 0
      startY = 0
      maxDistancePx = 0
      dragging = false
      lastGestureWasDrag = false
      lastDragEndMs = -Infinity
    },
  }
}

/**
 * Computes centroid and distance between two active touch points for pinch-to-zoom and two-finger pan.
 */
export function computePinchState(
  first: TouchPoint2D,
  second: TouchPoint2D,
): PinchMetrics {
  return {
    centerX: (first.x + second.x) / 2,
    centerY: (first.y + second.y) / 2,
    distance: Math.hypot(second.x - first.x, second.y - first.y),
  }
}

export interface MinimalDomTarget {
  readonly tagName?: string
  readonly isContentEditable?: boolean
  readonly closest?: (selector: string) => unknown
}

const INTERACTIVE_HTML_SELECTOR =
  'button, input, select, textarea, a, label, [role="button"], [role="slider"], [role="dialog"], [data-camera-ignore="true"]'

const TYPING_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

/**
 * Ensures HTML overlay / HUD controls never interfere with 3D board camera controls.
 * Returns true when an event originated outside the WebGL canvas or inside an interactive HTML control.
 */
export function shouldIgnoreDomEvent(
  target: unknown,
  canvasElement: unknown,
): boolean {
  if (!target || !canvasElement) {
    return true
  }
  if (target !== canvasElement) {
    return true
  }
  const maybeEl = target as MinimalDomTarget
  if (typeof maybeEl.closest === 'function') {
    const interactiveAncestor = maybeEl.closest(INTERACTIVE_HTML_SELECTOR)
    if (interactiveAncestor) {
      return true
    }
  }
  return false
}

/**
 * Returns true when keyboard focus is inside a text input, select, textarea, or contentEditable element.
 */
export function isTypingElement(target: unknown): boolean {
  if (!target || typeof target !== 'object') {
    return false
  }
  const maybeEl = target as MinimalDomTarget
  if (maybeEl.isContentEditable) {
    return true
  }
  if (typeof maybeEl.tagName === 'string') {
    return TYPING_TAG_NAMES.has(maybeEl.tagName.toUpperCase())
  }
  return false
}
