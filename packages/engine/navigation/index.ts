export { NAVIGATION_ERROR_CODES, NavigationError } from "./errors.ts";
export type { NavigationErrorCode, NavigationIssue } from "./errors.ts";

export type {
  AccessibleZonesOptions,
  CommandId,
  Connection,
  ConnectionChangedEvent,
  ConnectionId,
  ConnectionInput,
  ConnectionKind,
  Direction,
  Door,
  DoorId,
  DoorOpenContext,
  DoorOpenedEvent,
  DoorOpenOptions,
  DoorOpenPolicy,
  DoorOpenPolicyDecision,
  DoorOpenRejectedEvent,
  DoorState,
  EntityId,
  EntityMovedEvent,
  GraphInput,
  GraphValidationResult,
  JsonPrimitive,
  JsonValue,
  LineOfSightBlock,
  LineOfSightOptions,
  LineOfSightResult,
  Metadata,
  MovementCommand,
  MovementCostContext,
  MovementCostPolicy,
  MovementOptions,
  MovementRejectedEvent,
  MovementResult,
  MovingEntity,
  MultiZoneMoveTraceResult,
  NavigationEvent,
  NavigationGraph,
  NavigationState,
  NavigationStateInput,
  NeighborInfo,
  OpenDoorCommand,
  OpenDoorResult,
  PassageState,
  PathfindingOptions,
  PathResult,
  PlayerId,
  TileId,
  ValidationResult,
  VisibilityState,
  Zone,
  ZoneCategory,
  ZoneId,
} from "./types.ts";

export {
  compareIds,
  createGraph,
  deserializeGraph,
  getDoor,
  getZone,
  getZonesByTile,
  serializeGraph,
  validateGraph,
} from "./graph.ts";

export {
  getAccessibleZones,
  getConnection,
  getConnectionsForZone,
  getNeighbors,
  invertDirection,
} from "./connections.ts";

export { validateCommandContext } from "./validation.ts";
export type {
  BaseCommandContext,
  CommandContextCheck,
  ResolvedCommandContext,
} from "./validation.ts";

export {
  canMove,
  createNavigationState,
  getMovementCost,
  moveEntity,
  traceMultiZoneMove,
} from "./movement.ts";

export { canOpenDoor, getDoorConnections, openDoor } from "./doors.ts";

export { findShortestPath, getDistance } from "./pathfinding.ts";

export { evaluateLineOfSight, hasLineOfSight, isBuildingZone, isVaultZone } from "./visibility.ts";
