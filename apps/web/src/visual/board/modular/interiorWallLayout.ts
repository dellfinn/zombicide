import type {
  BoardGridMetrics,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  WorldVec3,
} from "./contractTypes.ts";
import { globalZoneCoordToWorldXZ } from "./layoutMath.ts";

export const INTERIOR_WALL_MODEL_BASE_URL = "/models/interior-walls" as const;
export const INTERIOR_WALL_REFERENCE_CELL_SIZE = 1.6667 as const;

export const INTERIOR_WALL_MODELS = {
  straight: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_straight.glb`,
  doorway: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_doorway.glb`,
  arch: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_arch.glb`,
  corner: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_corner.glb`,
  window: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_window.glb`,
} as const;

export type InteriorWallKind = keyof typeof INTERIOR_WALL_MODELS;

export interface InteriorWallPlacement {
  readonly id: string;
  readonly kind: InteriorWallKind;
  readonly modelUrl: string;
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly scale: readonly [number, number, number];
  readonly scaleX: number;
  readonly sourceEdgeKey?: string;
  readonly sourceTransitionKind?: EdgeTransitionKind;
}

type CardinalAxisDir = "+X" | "-X" | "+Z" | "-Z";

interface VertexAccumulator {
  readonly globalX: number;
  readonly globalY: number;
  readonly directions: Set<CardinalAxisDir>;
}

const CUTAWAY_WINDOW_THRESHOLD_PERCENT = 30;

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

export function fnv1aHash32(input: string, seed = 0): number {
  let hash = (0x811c9dc5 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.codePointAt(i) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function resolveWallKindForTransition(
  transition: EdgeTransitionSpec,
  seed: number,
): Exclude<InteriorWallKind, "corner"> | null {
  if (transition.kind === "cutaway-wall-trim") {
    const bucket = fnv1aHash32(transition.edgeKey, seed) % 100;
    return bucket < CUTAWAY_WINDOW_THRESHOLD_PERCENT ? "window" : "straight";
  }
  if (transition.kind === "interior-wall-trim") return "straight";
  if (transition.kind === "door-threshold-step" || transition.kind === "interior-door-threshold") {
    return "doorway";
  }
  if (transition.kind === "interior-arch") return "arch";
  return null;
}

function vertexKey(globalX: number, globalY: number): string {
  return `${Math.round(globalX * 2)},${Math.round(globalY * 2)}`;
}

function registerVertexDirection(
  vertices: Map<string, VertexAccumulator>,
  globalX: number,
  globalY: number,
  dir: CardinalAxisDir,
): void {
  const key = vertexKey(globalX, globalY);
  let entry = vertices.get(key);
  if (!entry) {
    entry = {
      globalX: Math.round(globalX * 2) / 2,
      globalY: Math.round(globalY * 2) / 2,
      directions: new Set<CardinalAxisDir>(),
    };
    vertices.set(key, entry);
  }
  entry.directions.add(dir);
}

function registerTransitionVertices(
  transition: EdgeTransitionSpec,
  vertices: Map<string, VertexAccumulator>,
): void {
  if (transition.axis === "horizontal") {
    registerVertexDirection(
      vertices,
      transition.midpointGlobalX - 0.5,
      transition.midpointGlobalY,
      "+X",
    );
    registerVertexDirection(
      vertices,
      transition.midpointGlobalX + 0.5,
      transition.midpointGlobalY,
      "-X",
    );
    return;
  }
  registerVertexDirection(
    vertices,
    transition.midpointGlobalX,
    transition.midpointGlobalY - 0.5,
    "+Z",
  );
  registerVertexDirection(
    vertices,
    transition.midpointGlobalX,
    transition.midpointGlobalY + 0.5,
    "-Z",
  );
}

function resolveCornerRotationY(directions: ReadonlySet<CardinalAxisDir>): number | null {
  if (directions.size !== 2) return null;
  const hasPosX = directions.has("+X");
  const hasNegX = directions.has("-X");
  const hasPosZ = directions.has("+Z");
  const hasNegZ = directions.has("-Z");
  if (hasPosX && hasNegZ) return 0;
  if (hasPosX && hasPosZ) return -Math.PI / 2;
  if (hasNegX && hasPosZ) return Math.PI;
  if (hasNegX && hasNegZ) return Math.PI / 2;
  return null;
}

function sortStringsAsc(keys: Iterable<string>): string[] {
  const result: string[] = [];
  for (const key of keys) {
    let idx = result.length;
    while (idx > 0 && result[idx - 1] > key) {
      result[idx] = result[idx - 1];
      idx -= 1;
    }
    result[idx] = key;
  }
  return result;
}

function appendCornerPlacements(
  vertices: ReadonlyMap<string, VertexAccumulator>,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  scaleX: number,
  placements: InteriorWallPlacement[],
): void {
  for (const key of sortStringsAsc(vertices.keys())) {
    const vertex = vertices.get(key);
    if (!vertex) continue;
    const cornerRotationY = resolveCornerRotationY(vertex.directions);
    if (cornerRotationY === null) continue;
    const [worldX, worldZ] = globalZoneCoordToWorldXZ(
      vertex.globalX,
      vertex.globalY,
      boardMetrics,
      gridSize,
    );
    placements.push({
      id: `corner:${key}`,
      kind: "corner",
      modelUrl: INTERIOR_WALL_MODELS.corner,
      position: [worldX, 0, worldZ],
      rotationY: cleanZero(cornerRotationY),
      scale: [scaleX, 1, scaleX],
      scaleX,
    });
  }
}

export function computeInteriorWallPlacements(
  transitions: readonly EdgeTransitionSpec[],
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  seed = 0,
): readonly InteriorWallPlacement[] {
  if (!Number.isFinite(boardMetrics.tileSize) || boardMetrics.tileSize <= 0) {
    throw new Error(`boardMetrics.tileSize inválido: ${String(boardMetrics.tileSize)}`);
  }
  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`);
  }

  const scaleX = cleanZero(boardMetrics.tileSize / gridSize / INTERIOR_WALL_REFERENCE_CELL_SIZE);
  const placements: InteriorWallPlacement[] = [];
  const vertices = new Map<string, VertexAccumulator>();
  const seenEdgeKeys = new Set<string>();

  for (const transition of transitions) {
    const kind = resolveWallKindForTransition(transition, seed);
    if (!kind || seenEdgeKeys.has(transition.edgeKey)) continue;
    seenEdgeKeys.add(transition.edgeKey);

    const [worldX, worldZ] = globalZoneCoordToWorldXZ(
      transition.midpointGlobalX,
      transition.midpointGlobalY,
      boardMetrics,
      gridSize,
    );
    placements.push({
      id: `wall:${transition.edgeKey}`,
      kind,
      modelUrl: INTERIOR_WALL_MODELS[kind],
      position: [worldX, 0, worldZ],
      rotationY: cleanZero(transition.axis === "horizontal" ? 0 : Math.PI / 2),
      scale: [scaleX, 1, 1],
      scaleX,
      sourceEdgeKey: transition.edgeKey,
      sourceTransitionKind: transition.kind,
    });
    registerTransitionVertices(transition, vertices);
  }

  appendCornerPlacements(vertices, boardMetrics, gridSize, scaleX, placements);
  return placements;
}
