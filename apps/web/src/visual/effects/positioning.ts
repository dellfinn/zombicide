import type {
  EdgeMidpointResult,
  MarkerOffsetOptions,
  MarkerSlot,
  WorldVec3,
  ZoneWorldBounds,
} from "./types";

const DEFAULT_TABLETOP_Y = 0;

const SLOT_VECTORS: Readonly<Record<MarkerSlot, readonly [number, number]>> = {
  center: [0, 0],
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
  northeast: [0.85, -0.85],
  northwest: [-0.85, -0.85],
  southeast: [0.85, 0.85],
  southwest: [-0.85, 0.85],
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Calcula o ponto médio exato na fronteira entre duas zonas adjacentes no plano XZ
 * e a rotação Y necessária para alinhar um marcador de porta paralelo à aresta compartilhada.
 *
 * Convenção da geometria local da porta:
 * - largura da porta ao longo de X, espessura ao longo de Z.
 * - Zonas separadas em Z (Norte/Sul, eixo vertical) -> rotationY = 0.
 * - Zonas separadas em X (Oeste/Leste, eixo horizontal) -> rotationY = Math.PI / 2.
 */
function computeHorizontalMidpoint(
  fromZone: ZoneWorldBounds,
  toZone: ZoneWorldBounds,
  dx: number,
  elevationY: number,
  epsilon: number,
): EdgeMidpointResult {
  const signX = dx >= 0 ? 1 : -1;
  const midX =
    (fromZone.center[0] +
      signX * (fromZone.width / 2) +
      toZone.center[0] -
      signX * (toZone.width / 2)) /
    2;
  const overlapMinZ = Math.max(
    fromZone.center[2] - fromZone.depth / 2,
    toZone.center[2] - toZone.depth / 2,
  );
  const overlapMaxZ = Math.min(
    fromZone.center[2] + fromZone.depth / 2,
    toZone.center[2] + toZone.depth / 2,
  );
  const hasOverlap = overlapMaxZ > overlapMinZ + epsilon;
  return {
    position: [
      midX,
      elevationY,
      hasOverlap ? (overlapMinZ + overlapMaxZ) / 2 : (fromZone.center[2] + toZone.center[2]) / 2,
    ],
    rotationY: Math.PI / 2,
    axis: "horizontal",
    normal: [signX, 0, 0],
    span: hasOverlap ? overlapMaxZ - overlapMinZ : Math.min(fromZone.depth, toZone.depth),
  };
}

function computeVerticalMidpoint(
  fromZone: ZoneWorldBounds,
  toZone: ZoneWorldBounds,
  dz: number,
  elevationY: number,
  epsilon: number,
): EdgeMidpointResult {
  const signZ = dz >= 0 ? 1 : -1;
  const midZ =
    (fromZone.center[2] +
      signZ * (fromZone.depth / 2) +
      toZone.center[2] -
      signZ * (toZone.depth / 2)) /
    2;
  const overlapMinX = Math.max(
    fromZone.center[0] - fromZone.width / 2,
    toZone.center[0] - toZone.width / 2,
  );
  const overlapMaxX = Math.min(
    fromZone.center[0] + fromZone.width / 2,
    toZone.center[0] + toZone.width / 2,
  );
  const hasOverlap = overlapMaxX > overlapMinX + epsilon;
  return {
    position: [
      hasOverlap ? (overlapMinX + overlapMaxX) / 2 : (fromZone.center[0] + toZone.center[0]) / 2,
      elevationY,
      midZ,
    ],
    rotationY: 0,
    axis: "vertical",
    normal: [0, 0, signZ],
    span: hasOverlap ? overlapMaxX - overlapMinX : Math.min(fromZone.width, toZone.width),
  };
}

export function computeEdgeMidpoint(
  fromZone: ZoneWorldBounds,
  toZone: ZoneWorldBounds,
  elevationY: number = DEFAULT_TABLETOP_Y,
): EdgeMidpointResult {
  const dx = toZone.center[0] - fromZone.center[0];
  const dz = toZone.center[2] - fromZone.center[2];
  const absDx = Math.abs(dx);
  const absDz = Math.abs(dz);
  const epsilon = 1e-6;

  if (absDx < epsilon && absDz < epsilon) {
    return {
      position: [fromZone.center[0], elevationY, fromZone.center[2]],
      rotationY: 0,
      axis: "horizontal",
      normal: [0, 0, 1],
      span: Math.min(fromZone.width, fromZone.depth),
    };
  }
  if (absDx > absDz + epsilon)
    return computeHorizontalMidpoint(fromZone, toZone, dx, elevationY, epsilon);
  if (absDz > absDx + epsilon)
    return computeVerticalMidpoint(fromZone, toZone, dz, elevationY, epsilon);

  const length = Math.hypot(dx, dz);
  return {
    position: [
      (fromZone.center[0] + toZone.center[0]) / 2,
      elevationY,
      (fromZone.center[2] + toZone.center[2]) / 2,
    ],
    rotationY: Math.atan2(dx, dz),
    axis: "diagonal",
    normal: [dx / length, 0, dz / length],
    span: Math.min(fromZone.width, fromZone.depth),
  };
}

/**
 * Calcula uma posição determinística dentro de uma zona para apoiar marcadores de mesa
 * (faróis, carroça, saída, ruído, zona de invasão) sem colidir com o centro ocupado por miniaturas.
 */
export function computeMarkerOffset(
  zone: ZoneWorldBounds,
  slot: MarkerSlot = "center",
  options: MarkerOffsetOptions = {},
): WorldVec3 {
  const elevationY = options.elevationY ?? DEFAULT_TABLETOP_Y;
  const marginRatio = clamp(options.marginRatio ?? 0.32, 0, 0.45);

  if (options.ringCount !== undefined && options.ringCount > 1 && options.ringIndex !== undefined) {
    const safeCount = Math.max(1, Math.floor(options.ringCount));
    const safeIndex = ((Math.floor(options.ringIndex) % safeCount) + safeCount) % safeCount;
    const angle = (2 * Math.PI * safeIndex) / safeCount - Math.PI / 2;
    const offsetX = Math.cos(angle) * zone.width * marginRatio;
    const offsetZ = Math.sin(angle) * zone.depth * marginRatio;
    return [zone.center[0] + offsetX, elevationY, zone.center[2] + offsetZ];
  }

  const [dirX, dirZ] = SLOT_VECTORS[slot];
  const offsetX = dirX * zone.width * marginRatio;
  const offsetZ = dirZ * zone.depth * marginRatio;

  return [zone.center[0] + offsetX, elevationY, zone.center[2] + offsetZ];
}
