import { useEffect, useRef, type RefObject } from "react";
import type { ZoneWorldBounds } from "../visual/board";
import type { BoardCameraHandle } from "../visual/camera";
import type { RoundPresentationItem } from "../visual/studio/RoundEventPresentation";
import { computeCombinedZoneBounds } from "./helpers";

export function ActiveTurnCameraFocus({
  controllerRef,
  turnKey,
  position,
  reducedMotion,
  enabled,
}: {
  readonly controllerRef: RefObject<BoardCameraHandle | null>;
  readonly turnKey: string;
  readonly position: readonly [number, number, number] | null;
  readonly reducedMotion: boolean;
  readonly enabled: boolean;
}) {
  const lastFocusedTurnKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !position)
      return () => {
        /* no-op */
      };
    if (lastFocusedTurnKeyRef.current === turnKey)
      return () => {
        /* no-op */
      };

    const applyFocus = () => {
      const handle = controllerRef.current;
      if (!handle) return false;
      lastFocusedTurnKeyRef.current = turnKey;
      const currentZoom = handle.getPose().zoom;
      handle.focusEntity(position, {
        durationMs: reducedMotion ? 0 : 520,
        easing: "easeInOutCubic",
        zoom: currentZoom,
        preserveZoomIfCloser: true,
      });
      return true;
    };

    if (applyFocus())
      return () => {
        /* no-op */
      };
    const rafId = window.requestAnimationFrame(() => {
      applyFocus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [controllerRef, enabled, turnKey, position, reducedMotion]);

  return null;
}

export function PresentationCameraFocus({
  controllerRef,
  activeItem,
  zoneBoundsById,
  returnPosition,
  reducedMotion,
}: {
  readonly controllerRef: RefObject<BoardCameraHandle | null>;
  readonly activeItem: RoundPresentationItem | null;
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>;
  readonly returnPosition: readonly [number, number, number] | null;
  readonly reducedMotion: boolean;
}) {
  const lastFocusKeyRef = useRef<string | null>(null);
  const preSequenceZoomRef = useRef<number | null>(null);

  useEffect(() => {
    const handle = controllerRef.current;
    if (!activeItem) {
      lastFocusKeyRef.current = null;
      if (preSequenceZoomRef.current !== null && handle && returnPosition) {
        const restoreZoom = preSequenceZoomRef.current;
        preSequenceZoomRef.current = null;
        handle.focusEntity(returnPosition, {
          durationMs: reducedMotion ? 0 : 520,
          easing: "easeInOutCubic",
          zoom: restoreZoom,
          preserveZoomIfCloser: false,
        });
      } else {
        preSequenceZoomRef.current = null;
      }
      return () => {
        /* no-op */
      };
    }
    if (lastFocusKeyRef.current === activeItem.id)
      return () => {
        /* no-op */
      };

    const applyFocus = () => {
      const currentHandle = controllerRef.current;
      if (!currentHandle) return false;
      preSequenceZoomRef.current ??= currentHandle.getPose().zoom;
      lastFocusKeyRef.current = activeItem.id;

      if (activeItem.kind === "zombie_movement") {
        const combined = computeCombinedZoneBounds(activeItem.involvedZoneIds, zoneBoundsById);
        if (combined) {
          currentHandle.focusZone(combined, {
            durationMs: reducedMotion ? 0 : 540,
            easing: "easeInOutCubic",
            padding: 1.55,
          });
        }
        return true;
      }

      const targetPos =
        activeItem.zoneId !== undefined && activeItem.zoneId !== ""
          ? (zoneBoundsById[activeItem.zoneId]?.center ?? null)
          : null;
      if (!targetPos) return true;

      if (activeItem.kind === "armor_roll" || activeItem.kind === "zombie_attack") {
        currentHandle.focusEntity(targetPos, {
          durationMs: reducedMotion ? 0 : 480,
          easing: "easeInOutCubic",
          zoomFactor: 2.35,
          preserveZoomIfCloser: true,
        });
        if (!reducedMotion) {
          currentHandle.shake?.(0.14, 280);
        }
        return true;
      }

      currentHandle.focusEntity(targetPos, {
        durationMs: reducedMotion ? 0 : 620,
        easing: "easeInOutCubic",
        zoomFactor: 2.85,
        preserveZoomIfCloser: true,
      });
      return true;
    };

    if (applyFocus())
      return () => {
        /* no-op */
      };
    const rafId = window.requestAnimationFrame(() => {
      applyFocus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [controllerRef, activeItem, zoneBoundsById, returnPosition, reducedMotion]);

  return null;
}
