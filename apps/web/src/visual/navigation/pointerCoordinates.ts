import type { PointerNDC, ScreenPoint, ViewportRect, WorldVec3, ZoneWorldBounds } from "./types.ts";

const DRAG_THRESHOLD_DEFAULT_PX = 5;

/**
 * Converte coordenadas de ponteiro em pixels na tela para NDC (`[-1..1]`) do Three.js.
 */
export function screenToPointerNDC(point: ScreenPoint, viewport: ViewportRect): PointerNDC {
  if (viewport.width <= 0 || viewport.height <= 0) {
    return { x: 0, y: 0 };
  }
  const rawNx = ((point.x - viewport.left) / viewport.width) * 2 - 1;
  const rawNy = -(((point.y - viewport.top) / viewport.height) * 2 - 1);
  return {
    x: rawNx === 0 ? 0 : rawNx,
    y: rawNy === 0 ? 0 : rawNy,
  };
}

/**
 * Converte coordenadas NDC (`[-1..1]`) do Three.js de volta para pixels na tela.
 */
export function pointerNDCToScreen(ndc: PointerNDC, viewport: ViewportRect): ScreenPoint {
  const x = viewport.left + ((ndc.x + 1) / 2) * viewport.width;
  const y = viewport.top + ((1 - ndc.y) / 2) * viewport.height;
  return { x, y };
}

/**
 * Determina se um gesto de ponteiro ultrapassou o limiar de arraste da câmera (C02).
 * Usado para ignorar cliques acidentais ao fazer pan/órbita da câmera.
 */
export function isPointerDrag(
  start: ScreenPoint,
  end: ScreenPoint,
  thresholdPx = DRAG_THRESHOLD_DEFAULT_PX,
): boolean {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return Math.hypot(dx, dy) >= thresholdPx;
}

/**
 * Verifica se um ponto 3D (projetado no plano XZ) está contido nos limites de uma zona.
 * Usa ray-casting 2D quando `bounds.polygon` possui 3+ vértices; caso contrário usa AABB.
 */
export function pointInZoneBounds(world: WorldVec3, bounds: ZoneWorldBounds): boolean {
  const px = world[0];
  const pz = world[2];

  if (bounds.polygon && bounds.polygon.length >= 3) {
    let inside = false;
    const poly = bounds.polygon;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0];
      const zi = poly[i][2];
      const xj = poly[j][0];
      const zj = poly[j][2];

      const intersects = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi;
      if (intersects) inside = !inside;
    }
    return inside;
  }

  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  return (
    px >= bounds.center[0] - halfW &&
    px <= bounds.center[0] + halfW &&
    pz >= bounds.center[2] - halfD &&
    pz <= bounds.center[2] + halfD
  );
}
