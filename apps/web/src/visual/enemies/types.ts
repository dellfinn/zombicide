/**
 * Contrato Compartilhado 3D — Módulo de Miniaturas de Inimigos e Horda
 *
 * Sistema de eixos:
 * - Plano horizontal XZ, altura em +Y
 * - Superfície do tabuleiro em Y = 0 (espessura da peça em Y ∈ [-DEFAULT_TILE_THICKNESS, 0])
 * - Overlays de navegação em Y ∈ [0.02, 0.06]
 * - Base das miniaturas apoiada exatamente em Y = 0
 */

export const DEFAULT_TILE_SIZE = 5;
export const DEFAULT_TILE_THICKNESS = 0.16;
export const MINIATURE_BASE_Y = 0;
export const NAVIGATION_OVERLAY_MIN_Y = 0.02;
export const NAVIGATION_OVERLAY_MAX_Y = 0.06;

export type WorldVec3 = readonly [number, number, number];

/**
 * Rotação em graus no sentido horário olhando de +Y para baixo.
 * Conversão Three.js: rotationY = -(rotation * Math.PI) / 180.
 */
export type QuarterTurn = 0 | 90 | 180 | 270;

export interface ZoneWorldBounds {
  readonly zoneId: string;
  readonly tileId: string;
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
  readonly polygon?: readonly WorldVec3[];
}

/**
 * Estruturalmente compatível com `EnemyDefinition` de `packages/engine/enemies/types.ts`.
 */
export interface EnemyDefinitionLike {
  readonly typeId: string;
  readonly name: string;
  readonly actionsPerActivation: number;
  readonly damage: number;
  readonly armor: number;
  readonly maxHealth: number;
}

/**
 * Estruturalmente compatível com `EnemyState` de `packages/engine/enemies/types.ts`.
 */
export interface EnemyStateLike {
  readonly id: string;
  readonly typeId: string;
  readonly zoneId: string;
  readonly health: number;
}

/**
 * Estruturalmente compatível com `ZoneViewModel` de `packages/engine/view/types.ts`.
 */
export interface ZoneViewModelLike {
  readonly zoneId: string;
  readonly tileId: string;
  readonly enemyIds: readonly string[];
  readonly entityIds: readonly string[];
  readonly totalMiniatures: number;
  readonly isCrowded: boolean;
  readonly crowdBadge: string | null;
}

export type EnemyArchetype =
  | "walker"
  | "runner"
  | "fatty"
  | "abomination"
  | "necromancer"
  | "generic";

export interface EnemyPalette {
  readonly baseRing: string;
  readonly plinth: string;
  readonly skin: string;
  readonly garment: string;
  readonly accent: string;
  readonly eyeGlow: string;
  readonly targetHighlight: string;
}

export interface EnemyVisualSpec {
  readonly archetype: EnemyArchetype;
  readonly label: string;
  readonly shortLabel: string;
  readonly scale: number;
  readonly baseRadius: number;
  readonly baseHeight: number;
  readonly bodyHeight: number;
  readonly shoulderWidth: number;
  readonly priority: number;
  readonly palette: EnemyPalette;
}

export type EnemyVisualState =
  | "idle"
  | "targeted"
  | "damaged"
  | "eliminated"
  | "moving"
  | "attacking";

export interface EnemyVisualTransition {
  readonly state: EnemyVisualState;
  readonly eventKey?: string | number;
  readonly fromPosition?: WorldVec3;
  readonly targetPosition?: WorldVec3;
  readonly durationSec?: number;
}

export interface EnemyVisualInstance extends EnemyStateLike {
  readonly maxHealth?: number;
  readonly facing?: QuarterTurn;
  readonly facingRadians?: number;
  readonly modelUrl?: string;
  readonly animationUrl?: string;
  readonly variantId?: string;
  readonly visualState?: EnemyVisualState;
  readonly transition?: EnemyVisualTransition;
  readonly isTargeted?: boolean;
}

export interface EnemyLayoutInput {
  readonly id: string;
  readonly typeId: string;
  readonly baseRadius?: number;
}

export interface OccupiedSlot {
  readonly id?: string;
  readonly position: WorldVec3;
  readonly radius: number;
}

export type ReservedZoneArea =
  | {
      readonly kind: "circle";
      readonly center: WorldVec3;
      readonly radius: number;
    }
  | {
      readonly kind: "rect";
      readonly center: WorldVec3;
      readonly width: number;
      readonly depth: number;
    };

export interface ComputeEnemySlotOffsetsOptions {
  readonly maxVisibleMiniatures?: number;
  readonly crowdThreshold?: number;
  readonly margin?: number;
  readonly padding?: number;
  readonly occupiedSlots?: readonly OccupiedSlot[];
  readonly reservedAreas?: readonly ReservedZoneArea[];
  readonly definitions?: Readonly<Record<string, EnemyDefinitionLike>>;
  readonly stackByType?: boolean;
  readonly preferBackHalf?: boolean;
}

export interface EnemySlotPlacement {
  readonly enemyId: string;
  readonly typeId: string;
  readonly archetype: EnemyArchetype;
  readonly worldPosition: WorldVec3;
  readonly localOffset: readonly [number, number];
  readonly baseRadius: number;
  readonly facingRadians: number;
  readonly slotIndex: number;
  readonly stackCount?: number;
  readonly stackedEnemyIds?: readonly string[];
}

export interface EnemyCrowdTypeCount {
  readonly typeId: string;
  readonly archetype: EnemyArchetype;
  readonly label: string;
  readonly shortLabel: string;
  readonly count: number;
  readonly color: string;
}

export interface EnemyCrowdSummary {
  readonly totalCount: number;
  readonly byType: readonly EnemyCrowdTypeCount[];
  readonly isCrowded: boolean;
  readonly badgeLabel: string;
}

export interface EnemyZoneLayoutResult {
  readonly zoneId: string;
  readonly placements: readonly EnemySlotPlacement[];
  readonly hiddenEnemyIds: readonly string[];
  readonly crowdSummary: EnemyCrowdSummary;
  readonly showCrowdBadge: boolean;
  readonly badgeAnchor: WorldVec3;
}

export interface EnemySelectIntent {
  readonly kind: "select_enemy";
  readonly enemyId: string;
  readonly zoneId: string;
  readonly typeId: string;
}

export interface EnemyHoverIntent {
  readonly kind: "hover_enemy";
  readonly enemyId: string;
  readonly zoneId: string;
  readonly typeId: string;
}

export interface EnemyAnimationSample {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  readonly scale: number;
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly emissiveIntensity: number;
  readonly targetPulse: number;
  readonly visible: boolean;
  readonly active: boolean;
}
