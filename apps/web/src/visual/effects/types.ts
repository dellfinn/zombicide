import type { MissionObjective } from "../../../../../packages/engine/missions/types";
import type { DoorState } from "../../../../../packages/engine/navigation/types";
import type { DiceRollResult } from "../../../../../packages/engine/random/dice";
import type { DoorBadgeView } from "../../../../../packages/engine/view/types";

export type { DiceRollResult, DoorBadgeView, DoorState, MissionObjective };

import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
} from "../boardScale.ts";

/**
 * Constantes do Contrato Compartilhado 3D.
 * Plano horizontal XZ, altura +Y, topo das peças em Y = 0.
 */
export {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
};
export const TABLETOP_SURFACE_Y = 0;
export const NAVIGATION_OVERLAY_MIN_Y = 0.02;
export const NAVIGATION_OVERLAY_MAX_Y = 0.06;
export const FLAT_TOKEN_BASE_Y = 0.03;
export const FLAT_TOKEN_HEIGHT = 0.07;

export type WorldVec3 = readonly [number, number, number];

export interface ZoneWorldBounds {
  readonly zoneId: string;
  readonly tileId: string;
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
  readonly polygon?: readonly WorldVec3[];
}

export type EdgeAxis = "horizontal" | "vertical" | "diagonal";

export interface EdgeMidpointResult {
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly axis: EdgeAxis;
  readonly normal: WorldVec3;
  readonly span: number;
}

export type MarkerSlot =
  | "center"
  | "north"
  | "south"
  | "east"
  | "west"
  | "northeast"
  | "northwest"
  | "southeast"
  | "southwest";

export interface MarkerOffsetOptions {
  readonly elevationY?: number;
  readonly marginRatio?: number;
  readonly ringIndex?: number;
  readonly ringCount?: number;
}

export interface OpenDoorIntent {
  readonly type: "OPEN_DOOR_INTENT";
  readonly doorId: string;
  readonly zones: readonly [string, string];
  readonly currentState: DoorState;
}

export type DoorSymbolKind = "open_arch" | "closed_latch" | "locked_padlock";

export interface DoorVisualState {
  readonly state: DoorState;
  readonly frameColor: string;
  readonly leafColor: string;
  readonly accentColor: string;
  readonly emissiveColor: string;
  readonly emissiveIntensity: number;
  readonly leafOpenAngle: number;
  readonly symbol: DoorSymbolKind;
  readonly symbolGlyph: string;
  readonly label: string;
  readonly canRequestOpen: boolean;
}

export type ObjectiveBeaconStatus = "lit" | "unlit" | "completed";
export type ObjectiveMarkerVariant = "beacon" | "cart" | "exit";
export type ObjectiveSymbolKind =
  | "flame_lit"
  | "brazier_unlit"
  | "crest_completed"
  | "cart_wheel"
  | "exit_arch";

export interface BeaconVisualState {
  readonly status: ObjectiveBeaconStatus;
  readonly variant: ObjectiveMarkerVariant;
  readonly baseColor: string;
  readonly metalColor: string;
  readonly flameColor: string;
  readonly emissiveColor: string;
  readonly emissiveIntensity: number;
  readonly lightColor: string;
  readonly lightIntensity: number;
  readonly lightDistance: number;
  readonly hasFlame: boolean;
  readonly pulseSpeed: number;
  readonly symbol: ObjectiveSymbolKind;
  readonly label: string;
}

export interface MissionObjectiveMarkerDescriptor {
  readonly id: string;
  readonly zoneId: string;
  readonly variant: ObjectiveMarkerVariant;
  readonly status: ObjectiveBeaconStatus;
  readonly label: string;
}

export type NoiseIntensityTier = "silent" | "low" | "medium" | "high";

export interface NoiseTokenVisualState {
  readonly count: number;
  readonly visible: boolean;
  readonly badgeText: string;
  readonly intensityTier: NoiseIntensityTier;
  readonly baseColor: string;
  readonly ringColor: string;
  readonly accentColor: string;
  readonly emissiveIntensity: number;
}

export type SpawnZoneVariant = "standard" | "necromancer" | "breach";

export interface SpawnZoneVisualState {
  readonly active: boolean;
  readonly variant: SpawnZoneVariant;
  readonly baseColor: string;
  readonly runeColor: string;
  readonly emissiveColor: string;
  readonly emissiveIntensity: number;
  readonly pulseSpeed: number;
  readonly label: string;
}

export interface ClassifiedDie {
  readonly index: number;
  readonly value: number;
  readonly effectiveValue: number;
  readonly isHit: boolean;
  readonly isMaxFace: boolean;
  readonly isMinFace: boolean;
  readonly outcome: "hit" | "miss";
}

export interface DiceRollClassification {
  readonly dice: readonly ClassifiedDie[];
  readonly threshold: number;
  readonly sides: number;
  readonly computedHits: number;
  readonly serverHits: number;
  readonly hitsMatchServer: boolean;
  readonly totalDice: number;
}

export interface DoorMarker3DProps {
  readonly doorId: string;
  readonly state: DoorState;
  readonly fromZone: ZoneWorldBounds;
  readonly toZone: ZoneWorldBounds;
  /** Posicionamento ancorado à arquitetura da peça (resistente a rotação e resize). */
  readonly placementOverride?: EdgeMidpointResult;
  /** Tamanho atual da peça para escalar porta e hitbox proporcionalmente a DEFAULT_TILE_SIZE. */
  readonly tileSize?: number;
  readonly interactive?: boolean;
  readonly highlighted?: boolean;
  readonly showSymbolBadge?: boolean;
  readonly scale?: number;
  readonly onOpenDoorIntent?: (intent: OpenDoorIntent) => void;
}

export interface ObjectiveBeacon3DProps {
  readonly id: string;
  readonly zone: ZoneWorldBounds;
  readonly status: ObjectiveBeaconStatus;
  readonly variant?: ObjectiveMarkerVariant;
  readonly slot?: MarkerSlot;
  readonly offsetOptions?: MarkerOffsetOptions;
  readonly label?: string;
  readonly enablePointLight?: boolean;
  readonly animate?: boolean;
  readonly showLabel?: boolean;
  readonly onSelect?: (id: string, zoneId: string) => void;
}

export interface NoiseToken3DProps {
  readonly zone: ZoneWorldBounds;
  readonly count: number;
  readonly slot?: MarkerSlot;
  readonly offsetOptions?: MarkerOffsetOptions;
  readonly showZero?: boolean;
  readonly showBadge?: boolean;
  readonly onSelect?: (zoneId: string) => void;
}

export interface SpawnZoneMarker3DProps {
  readonly id?: string;
  readonly zone: ZoneWorldBounds;
  readonly active: boolean;
  readonly variant?: SpawnZoneVariant;
  /** Tamanho atual da peça para escalar selo, fumaça e partículas proporcionalmente a DEFAULT_TILE_SIZE. */
  readonly tileSize?: number;
  readonly slot?: MarkerSlot;
  readonly offsetOptions?: MarkerOffsetOptions;
  readonly label?: string;
  readonly animate?: boolean;
  readonly showLabel?: boolean;
  readonly onSelect?: (zoneId: string) => void;
}

export interface DiceTrayCombatSummary {
  readonly weaponName: string;
  readonly totalDamage: number;
  readonly armorBlocked: boolean;
  readonly eliminatedCount: number;
  readonly eliminatedNames?: readonly string[];
  readonly xpGained: number;
}

export interface DiceTraySummaryView {
  readonly frameVariant: "bronze" | "crimson";
  readonly showGlow: boolean;
  readonly thresholdLabel: string;
  readonly hitsLabel: string;
  readonly damageLabel: string | null;
  readonly eliminatedLabel: string | null;
  readonly xpLabel: string | null;
  readonly armorBlocked: boolean;
}

export interface DiceTrayOverlayProps {
  readonly rolls: readonly number[];
  readonly threshold: number;
  readonly hits: number;
  readonly effectiveRolls?: readonly number[];
  readonly sides?: number;
  readonly rollId?: string | number;
  readonly title?: string;
  readonly subtitle?: string;
  readonly combatSummary?: DiceTrayCombatSummary;
  readonly animate?: boolean;
  readonly animationDurationMs?: number;
  readonly visible?: boolean;
  readonly onClose?: () => void;
  readonly onAnimationComplete?: (classification: DiceRollClassification) => void;
  readonly className?: string;
}
