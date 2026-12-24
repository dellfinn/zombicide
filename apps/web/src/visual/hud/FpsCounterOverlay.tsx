import { memo, useEffect, useRef } from "react";

export interface FpsCounterOverlayProps {
  readonly enabled: boolean;
}

const OVERLAY_STYLE = {
  position: "fixed" as const,
  top: 12,
  right: 16,
  zIndex: 18_500_000,
  pointerEvents: "none" as const,
  padding: "4px 9px",
  borderRadius: 6,
  border: "1px solid rgba(212, 170, 96, 0.45)",
  background: "rgba(12, 10, 8, 0.88)",
  color: "#f5d897",
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  fontVariantNumeric: "tabular-nums" as const,
  boxShadow: "0 4px 14px rgba(0, 0, 0, 0.6)",
};

/**
 * Indicador leve de FPS e frame-time atualizado diretamente via ref DOM (zero re-renders React).
 */
export const FpsCounterOverlay = memo(function FpsCounterOverlay({
  enabled,
}: FpsCounterOverlayProps) {
  const labelRef = useRef<HTMLOutputElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof requestAnimationFrame !== "function") return () => {};
    let cancelled = false;
    let rafId = 0;
    let frameCount = 0;
    let windowStart = performance.now();
    let lastTs = windowStart;
    let maxDelta = 0;

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = now - lastTs;
      lastTs = now;
      if (dt > 0 && dt < 500) {
        frameCount += 1;
        if (dt > maxDelta) maxDelta = dt;
      }
      const elapsed = now - windowStart;
      if (elapsed >= 250) {
        const fps = frameCount > 0 ? Math.round((frameCount * 1000) / elapsed) : 0;
        const avgMs = frameCount > 0 ? (elapsed / frameCount).toFixed(1) : "0.0";
        if (labelRef.current) {
          labelRef.current.textContent = `${fps} FPS · ${avgMs} ms (max ${maxDelta.toFixed(0)} ms)`;
        }
        frameCount = 0;
        maxDelta = 0;
        windowStart = now;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <output ref={labelRef} style={OVERLAY_STYLE} aria-live="off" data-testid="fps-counter-overlay">
      -- FPS · -- ms
    </output>
  );
});
