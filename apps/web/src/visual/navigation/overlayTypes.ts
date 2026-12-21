import type { NavigationErrorCode } from "../../../../../packages/engine/navigation/errors.ts";
import type {
  DoorId,
  DoorState,
  EntityId,
  LineOfSightResult,
  PathResult,
  PlayerId,
  ZoneCategory,
  ZoneId,
} from "../../../../../packages/engine/navigation/types.ts";
import type { BoardViewModel, DoorBadgeView } from "../../../../../packages/engine/view/types.ts";
import type {
  AccessibilityCue,
  NavigationTheme,
  NavigationVisualRole,
  WorldVec3,
  ZoneWorldBounds,
} from "./types.ts";

export interface ZoneVisualState {
  readonly zoneId: ZoneId;
  readonly tileId: string;
  readonly category: ZoneCategory;
  readonly bounds: ZoneWorldBounds;
  readonly role: NavigationVisualRole;
  readonly color: string;
  readonly fillOpacity: number;
  readonly cue: AccessibilityCue;
  readonly selected: boolean;
  readonly hovered: boolean;
  readonly isAccessibleDestination: boolean;
  readonly isBlocked: boolean;
  readonly isInRange: boolean;
  readonly isOnPath: boolean;
  readonly pathStepIndex: number | null;
  readonly movementCost: number | null;
  readonly hasClosedDoor: boolean;
  readonly hasLockedDoor: boolean;
  readonly isShrouded: boolean;
  readonly isCrowded: boolean;
  readonly crowdBadge: string | null;
  readonly totalMiniatures: number;
  readonly entityIds: readonly EntityId[];
  readonly enemyIds: readonly string[];
  readonly doors: readonly DoorBadgeView[];
}

export interface DoorOverlayVisual {
  readonly doorId: DoorId;
  readonly state: DoorState;
  readonly zones: readonly [ZoneId, ZoneId];
  readonly position: WorldVec3;
  readonly color: string;
  readonly cue: AccessibilityCue;
  readonly actionable: boolean;
}

export interface PathOverlayVisual {
  readonly reachable: boolean;
  readonly zoneIds: readonly ZoneId[];
  readonly points: readonly WorldVec3[];
  readonly distance: number;
  readonly totalCost: number;
  readonly color: string;
  readonly cue: AccessibilityCue;
}

export interface LineOfSightOverlayVisual {
  readonly visible: boolean;
  readonly zoneIds: readonly ZoneId[];
  readonly points: readonly WorldVec3[];
  readonly distance: number;
  readonly blockedPoint: WorldVec3 | null;
  readonly blockedReason: string | null;
  readonly color: string;
  readonly cue: AccessibilityCue;
}

export interface NavigationVisualModel {
  readonly zones: readonly ZoneVisualState[];
  readonly doors: readonly DoorOverlayVisual[];
  readonly path: PathOverlayVisual | null;
  readonly lineOfSight: LineOfSightOverlayVisual | null;
  readonly rangeZoneIds: readonly ZoneId[];
  readonly hoveredZoneId: ZoneId | null;
  readonly selectedZoneId: ZoneId | null;
  readonly selectedEntityId: EntityId | null;
}

export interface NavigationVisualInput {
  readonly boardView: BoardViewModel;
  readonly zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>;
  readonly hoveredZoneId?: ZoneId | null;
  readonly selectedEntityId?: EntityId | null;
  readonly blockedZoneIds?: readonly ZoneId[];
  readonly shroudedZoneIds?: readonly ZoneId[];
  readonly rangeZoneIds?: readonly ZoneId[];
  readonly movementCosts?: Readonly<Record<ZoneId, number>>;
  readonly pathPreview?: PathResult | null;
  readonly lineOfSight?: LineOfSightResult | null;
  readonly theme?: NavigationTheme;
}

/** Função compatível com `explainCommandRejection` de `packages/engine/view/`. */
export type RejectionExplainer = (code: string | undefined, fallback?: string) => string;

export interface MoveNavigationIntent {
  readonly kind: "move";
  readonly commandId: string;
  readonly entityId: EntityId;
  readonly targetZoneId: ZoneId;
  readonly playerId: PlayerId;
  readonly issuedAt: number;
}

export interface OpenDoorNavigationIntent {
  readonly kind: "open_door";
  readonly commandId: string;
  readonly entityId: EntityId;
  readonly doorId: DoorId;
  readonly playerId: PlayerId;
  readonly issuedAt: number;
}

export type NavigationIntent = MoveNavigationIntent | OpenDoorNavigationIntent;

export interface NavigationIntentEmitter {
  emit(intent: NavigationIntent): void | Promise<void>;
}

export type NavigationRejectionCode = NavigationErrorCode | (string & Record<never, never>);

export interface NavigationRejectionInput {
  readonly code?: NavigationRejectionCode;
  readonly fallbackMessage?: string;
  readonly entityId?: EntityId;
  readonly targetZoneId?: ZoneId;
  readonly doorId?: DoorId;
  readonly commandId?: string;
  readonly timestamp?: number;
}

export interface NavigationRejectionFeedback {
  readonly code: string;
  readonly message: string;
  readonly color: string;
  readonly cue: AccessibilityCue;
  readonly entityId?: EntityId;
  readonly targetZoneId?: ZoneId;
  readonly doorId?: DoorId;
  readonly commandId?: string;
  readonly timestamp: number;
  readonly ariaLive: "assertive";
}

export interface ConfirmedMovementTrack {
  readonly entityId: EntityId;
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly fromWorld: WorldVec3;
  readonly toWorld: WorldVec3;
  readonly startedAtMs: number;
  readonly durationMs: number;
  readonly confirmedRevision: number;
  readonly arcHeight: number;
}

export interface SampledMovementPose {
  readonly position: WorldVec3;
  readonly progress: number;
  readonly done: boolean;
}
