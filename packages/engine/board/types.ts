import type {
  ConnectionKind,
  Direction,
  DoorState,
  NavigationGraph,
  PassageState,
  VisibilityState,
  ZoneCategory,
  ZoneId,
} from "../navigation/types.ts";

export type QuarterTurn = 0 | 90 | 180 | 270;
export type CardinalEdge = "north" | "east" | "south" | "west";

export interface TileInternalZone {
  readonly localId: string;
  readonly category: ZoneCategory;
  /** Coordenada local (0..gridSize-1) dentro da peça antes da rotação. */
  readonly x: number;
  readonly y: number;
}

export interface TileInternalConnection {
  readonly localId: string;
  readonly fromLocalZoneId: string;
  readonly toLocalZoneId: string;
  readonly kind: ConnectionKind;
  readonly passage: PassageState;
  readonly visibility: VisibilityState;
  readonly doorLocalId?: string;
  readonly doorInitialState?: DoorState;
  readonly cost?: number;
  readonly direction?: Direction;
}

export interface TileEdgeConnector {
  readonly localZoneId: string;
  readonly edge: CardinalEdge;
  /** Índice ao longo da borda (0..gridSize-1), contado no sentido horário ao redor da peça. */
  readonly slot: number;
  readonly kind: ConnectionKind;
  readonly passage: PassageState;
  readonly visibility: VisibilityState;
  readonly cost?: number;
}

export interface TileDefinition {
  readonly id: string;
  readonly face: string;
  /** Grade quadrada interna da peça (ex.: 2 para 2×2 zonas, 3 para 3×3 zonas). */
  readonly gridSize: number;
  readonly zones: readonly TileInternalZone[];
  readonly connections: readonly TileInternalConnection[];
  readonly edgeConnectors: readonly TileEdgeConnector[];
}

export interface PlacedTile {
  readonly tileInstanceId: string;
  readonly tileDefId: string;
  readonly col: number;
  readonly row: number;
  readonly rotation: QuarterTurn;
}

export interface AssembledZoneLayout {
  readonly zoneId: ZoneId;
  readonly tileInstanceId: string;
  readonly tileDefId: string;
  readonly face: string;
  readonly localId: string;
  readonly globalX: number;
  readonly globalY: number;
}

export interface EdgeMismatch {
  readonly tileA: string;
  readonly tileB: string;
  readonly edgeA: CardinalEdge;
  readonly slotA: number;
  readonly reason: string;
}

export interface AssembledBoardResult {
  readonly graph: NavigationGraph;
  readonly zonesLayout: Readonly<Record<ZoneId, AssembledZoneLayout>>;
  readonly crossTileConnectionsCount: number;
  readonly mismatches: readonly EdgeMismatch[];
}
