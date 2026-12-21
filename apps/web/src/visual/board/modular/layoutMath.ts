import {
  FLOOR_DECAL_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
  type BoardGridMetrics,
  type CardinalDirection,
  type EdgeAxis,
  type EdgeTransitionKind,
  type EdgeTransitionSpec,
  type FloorDecalPlacement,
  type QuarterTurn,
  type WorldVec3,
  type ZoneFloorSpec,
} from "./contractTypes.ts";

export interface ZoneWorldTransform {
  readonly zoneId: string;
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
}

export interface ZoneUvTransform {
  readonly rotationRad: number;
  readonly repeatX: 1 | -1;
  readonly repeatY: 1 | -1;
  readonly offsetX: number;
  readonly offsetY: number;
}

export interface EdgeTransitionTransform {
  readonly edgeKey: string;
  readonly kind: EdgeTransitionKind;
  readonly axis: EdgeAxis;
  readonly direction: CardinalDirection;
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly topY: number;
}

export interface DecalWorldTransform {
  readonly id: string;
  readonly decalId: string;
  readonly position: WorldVec3;
  readonly scale: number;
  readonly rotationY: number;
  readonly opacity: number;
}

const DEFAULT_TRANSITION_DIMENSIONS: Readonly<
  Record<EdgeTransitionKind, { readonly height: number; readonly widthRatio: number }>
> = {
  "seamless-blend": { height: 0, widthRatio: 0.16 },
  "cutaway-wall-trim": { height: 0.014, widthRatio: 0.14 },
  "door-threshold-step": { height: 0.014, widthRatio: 0.24 },
  "interior-arch": { height: 0.012, widthRatio: 0.14 },
  "interior-door-threshold": { height: 0.007, widthRatio: 0.18 },
  "interior-wall-trim": { height: 0.012, widthRatio: 0.11 },
  "stairs-module": { height: 0.016, widthRatio: 0.3 },
  "outer-bevel-border": { height: 0.012, widthRatio: 0.1 },
};

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} inválido: ${String(value)}`);
  }
}

function assertValidMetrics(metrics: BoardGridMetrics): void {
  if (!Number.isFinite(metrics.tileSize) || metrics.tileSize <= 0) {
    throw new Error(`boardMetrics.tileSize inválido: ${String(metrics.tileSize)}`);
  }
}

/**
 * Converte uma coordenada global de zona (ou ponto médio de aresta em coordenadas de zona)
 * para coordenadas mundiais [x, y, z] compatíveis com `computeBoardGridMetrics`.
 */
export function globalZoneCoordToWorldXZ(
  globalX: number,
  globalY: number,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
): readonly [number, number] {
  assertValidMetrics(boardMetrics);
  assertPositiveInteger(gridSize, "gridSize");

  const cellSize = boardMetrics.tileSize / gridSize;
  const originZoneX = boardMetrics.minCol * gridSize;
  const originZoneY = boardMetrics.minRow * gridSize;

  const worldX = boardMetrics.minX + (globalX - originZoneX + 0.5) * cellSize;
  const worldZ = boardMetrics.minZ + (globalY - originZoneY + 0.5) * cellSize;

  return [cleanZero(worldX), cleanZero(worldZ)];
}

/**
 * Calcula centro mundial, largura e profundidade de uma `ZoneFloorSpec` exatamente em `Y = 0`.
 */
export function computeZoneWorldTransform(
  zone: Pick<ZoneFloorSpec, "zoneId" | "globalX" | "globalY">,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
): ZoneWorldTransform {
  assertValidMetrics(boardMetrics);
  assertPositiveInteger(gridSize, "gridSize");

  const cellSize = boardMetrics.tileSize / gridSize;
  const [worldX, worldZ] = globalZoneCoordToWorldXZ(
    zone.globalX,
    zone.globalY,
    boardMetrics,
    gridSize,
  );

  return {
    zoneId: zone.zoneId,
    center: [worldX, FLOOR_SURFACE_Y, worldZ],
    width: cellSize,
    depth: cellSize,
  };
}

/**
 * Calcula parâmetros de transformação UV do grupo diedral D4 (4 rotações × espelhamentos)
 * sem distorção (`|repeatX| === 1`, `|repeatY| === 1`).
 */
export function computeZoneUvTransform(
  rotationDeg: QuarterTurn,
  flipX: boolean,
  flipY: boolean,
): ZoneUvTransform {
  const rotationRad = rotationDeg === 0 ? 0 : cleanZero(-(rotationDeg * Math.PI) / 180);
  const repeatX: 1 | -1 = flipX ? -1 : 1;
  const repeatY: 1 | -1 = flipY ? -1 : 1;
  const offsetX = flipX ? 1 : 0;
  const offsetY = flipY ? 1 : 0;

  return {
    rotationRad,
    repeatX,
    repeatY,
    offsetX,
    offsetY,
  };
}

/**
 * Aplica uma transformação D4 centrada em (0.5, 0.5) a um par UV (u, v) ∈ [0, 1]²,
 * preservando a área unitária e evitando distorção ou inversão de winding da malha.
 */
export function applyZoneUvTransformToPoint(
  u: number,
  v: number,
  transform: ZoneUvTransform,
): readonly [number, number] {
  const cx = (u - 0.5) * transform.repeatX;
  const cy = (v - 0.5) * transform.repeatY;
  const cos = Math.cos(transform.rotationRad);
  const sin = Math.sin(transform.rotationRad);

  const rx = cx * cos - cy * sin + 0.5;
  const ry = cx * sin + cy * cos + 0.5;

  return [cleanZero(rx), cleanZero(ry)];
}

/**
 * Converte direção cardeal em ângulo Y ortogonal (múltiplo exato de π/2).
 * Referência: `north` (-Z) -> 0, `east` (+X) -> -π/2, `south` (+Z) -> π, `west` (-X) -> π/2.
 */
const CARDINAL_DIRECTION_YAW: Readonly<Record<CardinalDirection, number>> = {
  north: 0,
  east: -Math.PI / 2,
  south: Math.PI,
  west: Math.PI / 2,
};

export function cardinalDirectionToYaw(direction: CardinalDirection): number {
  return CARDINAL_DIRECTION_YAW[direction];
}

/**
 * Calcula posição XZ exata sobre a aresta, rotação ortogonal (`horizontal` vs `vertical`),
 * comprimento do vão e altura rigorosamente limitada a `<= 0.016` (`FLOOR_TRANSITION_MAX_Y`).
 */
export function computeEdgeTransitionTransform(
  transition: EdgeTransitionSpec,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
): EdgeTransitionTransform {
  assertValidMetrics(boardMetrics);
  assertPositiveInteger(gridSize, "gridSize");

  const cellSize = boardMetrics.tileSize / gridSize;
  const [worldX, worldZ] = globalZoneCoordToWorldXZ(
    transition.midpointGlobalX,
    transition.midpointGlobalY,
    boardMetrics,
    gridSize,
  );

  const defaults = DEFAULT_TRANSITION_DIMENSIONS[transition.kind];
  const requestedCap =
    Number.isFinite(transition.maxElevationY) && transition.maxElevationY > 0
      ? Math.min(transition.maxElevationY, FLOOR_TRANSITION_MAX_Y)
      : FLOOR_TRANSITION_MAX_Y;

  const height =
    transition.kind === "seamless-blend"
      ? 0
      : cleanZero(clamp(Math.min(defaults.height, requestedCap), 0, FLOOR_TRANSITION_MAX_Y));

  const rotationY =
    transition.kind === "stairs-module"
      ? cardinalDirectionToYaw(transition.direction)
      : transition.axis === "horizontal"
        ? 0
        : Math.PI / 2;

  return {
    edgeKey: transition.edgeKey,
    kind: transition.kind,
    axis: transition.axis,
    direction: transition.direction,
    position: [worldX, FLOOR_SURFACE_Y, worldZ],
    rotationY: cleanZero(rotationY),
    length: cellSize,
    width: cleanZero(cellSize * defaults.widthRatio),
    height,
    topY: height,
  };
}

/**
 * Calcula a posição mundial `[x, 0.004, z]`, escala e rotação de um decalque sobre sua zona.
 * A altura `y` é fixada estritamente em `FLOOR_DECAL_Y = 0.004`.
 */
export function computeDecalWorldTransform(
  decal: FloorDecalPlacement,
  zoneCenter: WorldVec3,
  zoneSize: number,
): DecalWorldTransform {
  if (!Number.isFinite(zoneSize) || zoneSize <= 0) {
    throw new Error(`zoneSize inválido: ${String(zoneSize)}`);
  }

  const worldX = cleanZero(zoneCenter[0] + decal.offsetU * zoneSize);
  const worldZ = cleanZero(zoneCenter[2] + decal.offsetV * zoneSize);
  const scale = cleanZero(Math.max(0.01, decal.scale * zoneSize));

  return {
    id: decal.id,
    decalId: decal.decalId,
    position: [worldX, FLOOR_DECAL_Y, worldZ],
    scale,
    rotationY: cleanZero(decal.rotationRad),
    opacity: clamp(decal.opacity, 0, 1),
  };
}
