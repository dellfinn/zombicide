import type {
  AssembledZoneLayout,
  PlacedTile,
  QuarterTurn,
  TileDefinition,
} from "../../../../../packages/engine/board/types.ts";
import type { NavigationErrorCode } from "../../../../../packages/engine/navigation/errors.ts";
import type {
  DoorId,
  DoorState,
  EntityId,
  LineOfSightResult,
  NavigationState,
  PathResult,
  PlayerId,
  ZoneCategory,
  ZoneId,
} from "../../../../../packages/engine/navigation/types.ts";
import type {
  BoardViewModel,
  DoorBadgeView,
  ZoneViewModel,
} from "../../../../../packages/engine/view/types.ts";
import { DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS, REFERENCE_TILE_SIZE } from "../boardScale.ts";

export { DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS, REFERENCE_TILE_SIZE };

export const NAVIGATION_LAYER_Y = {
  ZONE_FILL: 0.022,
  ZONE_PATTERN: 0.028,
  ZONE_BORDER: 0.036,
  PATH_AND_LOS: 0.046,
  MARKER_AND_DOOR: 0.056,
} as const;

export const DEFAULT_DRAG_THRESHOLD_PX = 5;

export type WorldVec3 = readonly [number, number, number];

export interface MutableVec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ZoneWorldBounds {
  readonly zoneId: ZoneId;
  readonly tileId: string;
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
  readonly polygon?: readonly WorldVec3[];
}

export interface DomainTileCoord {
  readonly col: number;
  readonly row: number;
}

export interface DomainZoneCoord {
  readonly zoneId: ZoneId;
  readonly tileId: string;
  readonly col: number;
  readonly row: number;
  readonly localX?: number;
  readonly localY?: number;
  readonly gridSize?: number;
  readonly rotation?: QuarterTurn;
}

export interface BoardGridSpec {
  readonly cols: number;
  readonly rows: number;
  readonly tileSize?: number;
  readonly tileThickness?: number;
}

export interface TextureUV {
  readonly u: number;
  readonly v: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface ViewportRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface PointerNDC {
  readonly x: number;
  readonly y: number;
}

export type NavigationVisualRole =
  | "neutral"
  | "allowed"
  | "blocked"
  | "interaction"
  | "selected"
  | "inspect"
  | "path"
  | "range"
  | "los-clear"
  | "los-blocked";

export type AccessibilitySymbol =
  | "none"
  | "check"
  | "cross"
  | "gate"
  | "lock"
  | "arch"
  | "diamond"
  | "ring"
  | "chevron"
  | "bullseye"
  | "eye"
  | "eye-off";

export type AccessibilityPattern =
  | "solid"
  | "diagonal-stripes"
  | "crosshatch"
  | "dashed-border"
  | "double-border"
  | "dotted-border"
  | "step-nodes"
  | "radial-ring"
  | "solid-beam"
  | "broken-beam";

export interface NavigationPalette {
  readonly allowed: string;
  readonly blocked: string;
  readonly interaction: string;
  readonly selected: string;
  readonly inspect: string;
  readonly neutral: string;
  readonly path: string;
  readonly range: string;
  readonly losClear: string;
  readonly losBlocked: string;
  readonly textPrimary: string;
  readonly panelBg: string;
  readonly panelBorder: string;
}

export interface NavigationOpacityConfig {
  readonly zoneFill: number;
  readonly zoneFillHover: number;
  readonly zoneFillSelected: number;
  readonly pattern: number;
  readonly border: number;
  readonly path: number;
  readonly los: number;
}

export interface NavigationTheme {
  readonly colors: NavigationPalette;
  readonly opacity: NavigationOpacityConfig;
  readonly showAccessibilitySymbols: boolean;
  readonly showAccessibilityPatterns: boolean;
}

export interface PartialNavigationTheme {
  readonly colors?: Partial<NavigationPalette>;
  readonly opacity?: Partial<NavigationOpacityConfig>;
  readonly showAccessibilitySymbols?: boolean;
  readonly showAccessibilityPatterns?: boolean;
}

export interface AccessibilityCue {
  readonly symbol: AccessibilitySymbol;
  readonly glyph: string;
  readonly pattern: AccessibilityPattern;
  readonly ariaLabel: string;
}

export type {
  ConfirmedMovementTrack,
  DoorOverlayVisual,
  LineOfSightOverlayVisual,
  MoveNavigationIntent,
  NavigationIntent,
  NavigationIntentEmitter,
  NavigationRejectionCode,
  NavigationRejectionFeedback,
  NavigationRejectionInput,
  NavigationVisualInput,
  NavigationVisualModel,
  OpenDoorNavigationIntent,
  PathOverlayVisual,
  RejectionExplainer,
  SampledMovementPose,
  ZoneVisualState,
} from "./overlayTypes.ts";

export type {
  AssembledZoneLayout,
  BoardViewModel,
  DoorBadgeView,
  DoorId,
  DoorState,
  EntityId,
  LineOfSightResult,
  NavigationErrorCode,
  NavigationState,
  PathResult,
  PlacedTile,
  PlayerId,
  QuarterTurn,
  TileDefinition,
  ZoneCategory,
  ZoneId,
  ZoneViewModel,
};
