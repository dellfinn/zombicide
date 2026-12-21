/* oxlint-disable max-lines -- Definições públicas de tipos do módulo de navegação */
import type { NavigationErrorCode, NavigationIssue } from "./errors.ts";

export type ZoneId = string;
export type TileId = string;
export type ConnectionId = string;
export type DoorId = string;
export type EntityId = string;
export type PlayerId = string;
export type CommandId = string;

export type ZoneCategory =
  | "street"
  | "building"
  | "room"
  | "corridor"
  | "vault"
  | "spawn"
  | "exit"
  | (string & Record<never, never>);

export type ConnectionKind = "open" | "door" | "wall" | "stairs" | (string & Record<never, never>);
export type PassageState = "open" | "blocked";
export type VisibilityState = "clear" | "blocked";
export type DoorState = "open" | "closed" | "locked";
export type Direction = "north" | "south" | "east" | "west" | "up" | "down" | "none";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };
export type Metadata = Readonly<Record<string, JsonValue>>;

export interface Zone {
  readonly id: ZoneId;
  readonly tileId: TileId;
  readonly category: ZoneCategory;
  readonly metadata?: Metadata;
}

export interface ConnectionInput {
  readonly id: ConnectionId;
  readonly from: ZoneId;
  readonly to: ZoneId;
  readonly kind: ConnectionKind;
  readonly passage: PassageState;
  readonly visibility: VisibilityState;
  readonly bidirectional?: boolean;
  readonly doorId?: DoorId;
  readonly cost?: number;
  readonly direction?: Direction;
  readonly metadata?: Metadata;
}

export interface Connection {
  readonly id: ConnectionId;
  readonly from: ZoneId;
  readonly to: ZoneId;
  readonly kind: ConnectionKind;
  readonly passage: PassageState;
  readonly visibility: VisibilityState;
  readonly bidirectional: boolean;
  readonly doorId?: DoorId;
  readonly cost: number;
  readonly direction?: Direction;
  readonly metadata?: Metadata;
}

export interface Door {
  readonly id: DoorId;
  readonly state: DoorState;
  readonly zones: readonly [ZoneId, ZoneId];
  readonly metadata?: Metadata;
}

export interface GraphInput {
  readonly zones: readonly Zone[];
  readonly connections: readonly ConnectionInput[];
  readonly doors?: readonly Door[];
}

export interface NavigationGraph {
  readonly zones: Readonly<Record<ZoneId, Zone>>;
  readonly connections: Readonly<Record<ConnectionId, Connection>>;
  readonly doors: Readonly<Record<DoorId, Door>>;
}

export interface GraphValidationResult {
  readonly valid: boolean;
  readonly issues: readonly NavigationIssue[];
}

export interface NeighborInfo {
  readonly zone: Zone;
  readonly connection: Connection;
  readonly direction: Direction;
}

export interface MovingEntity {
  readonly id: EntityId;
  readonly zoneId: ZoneId;
  readonly actionsRemaining: number;
  readonly controllerId: PlayerId;
  readonly metadata?: Metadata;
}

export interface NavigationStateInput {
  readonly graph: NavigationGraph;
  readonly entities: readonly MovingEntity[];
  readonly activePlayerId?: PlayerId;
  readonly processedCommandIds?: readonly CommandId[];
}

export interface NavigationState {
  readonly graph: NavigationGraph;
  readonly entities: Readonly<Record<EntityId, MovingEntity>>;
  readonly activePlayerId?: PlayerId;
  readonly processedCommandIds: readonly CommandId[];
}

export interface MovementCommand {
  readonly commandId?: CommandId;
  readonly entityId: EntityId;
  readonly targetZoneId: ZoneId;
  readonly playerId: PlayerId;
}

export interface OpenDoorCommand {
  readonly commandId?: CommandId;
  readonly entityId: EntityId;
  readonly doorId: DoorId;
  readonly playerId: PlayerId;
}

export interface EntityMovedEvent {
  readonly type: "ENTITY_MOVED";
  readonly entityId: EntityId;
  readonly playerId: PlayerId;
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly cost: number;
}

export interface DoorOpenedEvent {
  readonly type: "DOOR_OPENED";
  readonly doorId: DoorId;
  readonly entityId: EntityId;
  readonly playerId: PlayerId;
  readonly zones: readonly [ZoneId, ZoneId];
  readonly cost: number;
}

export interface ConnectionChangedEvent {
  readonly type: "CONNECTION_CHANGED";
  readonly connectionId: ConnectionId;
  readonly from: ZoneId;
  readonly to: ZoneId;
  readonly passage: PassageState;
  readonly visibility: VisibilityState;
  readonly doorId?: DoorId;
}

export interface MovementRejectedEvent {
  readonly type: "MOVEMENT_REJECTED";
  readonly entityId: EntityId;
  readonly playerId: PlayerId;
  readonly targetZoneId: ZoneId;
  readonly code: NavigationErrorCode;
  readonly reason: string;
}

export interface DoorOpenRejectedEvent {
  readonly type: "DOOR_OPEN_REJECTED";
  readonly doorId: DoorId;
  readonly entityId: EntityId;
  readonly playerId: PlayerId;
  readonly code: NavigationErrorCode;
  readonly reason: string;
}

export type NavigationEvent =
  | EntityMovedEvent
  | DoorOpenedEvent
  | ConnectionChangedEvent
  | MovementRejectedEvent
  | DoorOpenRejectedEvent;

export interface ValidationResult {
  readonly valid: boolean;
  readonly code?: NavigationErrorCode;
  readonly reason?: string;
  readonly cost?: number;
}

export interface MovementResult {
  readonly ok: boolean;
  readonly state: NavigationState;
  readonly errorCode?: NavigationErrorCode;
  readonly errorMessage?: string;
  readonly costApplied: number;
  readonly events: readonly NavigationEvent[];
}

export interface OpenDoorResult {
  readonly ok: boolean;
  readonly state: NavigationState;
  readonly errorCode?: NavigationErrorCode;
  readonly errorMessage?: string;
  readonly costApplied: number;
  readonly events: readonly NavigationEvent[];
}

export interface MovementCostContext {
  readonly state: NavigationState;
  readonly entity: MovingEntity;
  readonly fromZone: Zone;
  readonly toZone: Zone;
  readonly connection: Connection;
}

export type MovementCostPolicy = (context: MovementCostContext) => number;

export interface MovementOptions {
  readonly costPolicy?: MovementCostPolicy;
  readonly defaultCost?: number;
}

export interface DoorOpenContext {
  readonly state: NavigationState;
  readonly entity: MovingEntity;
  readonly door: Door;
  readonly connections: readonly Connection[];
}

export interface DoorOpenPolicyDecision {
  readonly allowed: boolean;
  readonly code?: NavigationErrorCode;
  readonly reason?: string;
  readonly cost?: number;
  readonly visibilityOnOpen?: VisibilityState;
}

export type DoorOpenPolicy = (context: DoorOpenContext) => DoorOpenPolicyDecision;

export interface DoorOpenOptions {
  readonly policy?: DoorOpenPolicy;
  readonly defaultCost?: number;
  readonly visibilityOnOpen?: VisibilityState;
}

export interface AccessibleZonesOptions {
  readonly includeClosedDoors?: boolean;
  readonly predicate?: (connection: Connection, targetZone: Zone) => boolean;
}

export interface PathfindingOptions {
  readonly algorithm?: "auto" | "bfs" | "dijkstra";
  readonly maxCost?: number;
  readonly allowClosedDoors?: boolean;
  readonly allowLockedDoors?: boolean;
  readonly blockedZoneIds?: readonly ZoneId[];
  readonly costFn?: (connection: Connection, fromZone: Zone, toZone: Zone) => number;
  readonly canTraverse?: (connection: Connection, fromZone: Zone, toZone: Zone) => boolean;
}

export interface PathResult {
  readonly reachable: boolean;
  readonly path: readonly ZoneId[];
  readonly distance: number;
  readonly totalCost: number;
}

export interface LineOfSightOptions {
  readonly maxRange?: number;
  readonly requireStraightDirection?: boolean;
  readonly enforceBuildingLimit?: boolean;
  readonly enforceVaultBlock?: boolean;
  readonly blockedZoneIds?: readonly ZoneId[];
  readonly canSeeThroughConnection?: (connection: Connection, graph: NavigationGraph) => boolean;
}

export interface MultiZoneMoveTraceResult {
  readonly stoppedZoneId: ZoneId;
  readonly stepsTaken: number;
  readonly stoppedByZombie: boolean;
  readonly enteredZombieZoneId?: ZoneId;
  readonly traversedZoneIds: readonly ZoneId[];
}

export interface LineOfSightBlock {
  readonly zoneId?: ZoneId;
  readonly connectionId?: ConnectionId;
  readonly reason: string;
}

export interface LineOfSightResult {
  readonly visible: boolean;
  readonly path: readonly ZoneId[];
  readonly distance: number;
  readonly blockedBy?: LineOfSightBlock;
}
