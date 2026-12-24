import type { CharacterDefinition, CharacterState, DangerLevel } from "../characters/types.ts";
import type { EnemyState } from "../enemies/types.ts";
import type { ItemDefinition } from "../equipment/types.ts";
import type { InventoryState } from "../inventory/types.ts";
import type { MissionState } from "../missions/types.ts";
import type {
  DoorState,
  EntityId,
  NavigationState,
  ZoneCategory,
  ZoneId,
} from "../navigation/types.ts";

export interface DoorBadgeView {
  readonly doorId: string;
  readonly state: DoorState;
  readonly connectsZoneId: ZoneId;
}

export interface ZoneViewModel {
  readonly zoneId: ZoneId;
  readonly tileId: string;
  readonly category: ZoneCategory;
  readonly selected: boolean;
  readonly isAccessibleDestination: boolean;
  readonly isLit: boolean;
  readonly isBeaconActive: boolean;
  readonly entityIds: readonly EntityId[];
  readonly enemyIds: readonly string[];
  readonly totalMiniatures: number;
  readonly isCrowded: boolean;
  readonly crowdBadge: string | null;
  readonly doors: readonly DoorBadgeView[];
}

export interface BoardViewModel {
  readonly zones: readonly ZoneViewModel[];
  readonly selectedZone: ZoneViewModel | null;
  readonly accessibleDestinationIds: readonly ZoneId[];
  readonly totalMiniaturesOnBoard: number;
}

export interface BoardProjectionInput {
  readonly navigation: NavigationState;
  readonly activeEntityId?: EntityId;
  readonly selectedZoneId?: ZoneId | null;
  readonly mission?: MissionState;
  readonly enemies?: readonly EnemyState[];
}

export interface EquippedItemView {
  readonly instanceId: string;
  readonly definitionId: string;
  readonly name: string;
  readonly category: string;
}

export interface ActionAvailability {
  readonly action: "move" | "open_door" | "search" | "attack" | "trade" | "end_turn";
  readonly enabled: boolean;
  readonly disabledReason: string | null;
}

export interface CharacterSheetViewModel {
  readonly characterId: string;
  readonly name: string;
  readonly controllerId: string;
  readonly zoneId: ZoneId;
  readonly health: number;
  readonly maxHealth: number;
  readonly actionsRemaining: number;
  readonly xp: number;
  readonly dangerLevel: DangerLevel;
  readonly pressureLevel: number;
  readonly isActiveTurn: boolean;
  readonly unlockedSkills: readonly {
    readonly id: string;
    readonly name: string;
    readonly description: string;
  }[];
  readonly hands: readonly EquippedItemView[];
  readonly backpack: readonly EquippedItemView[];
  readonly armor: EquippedItemView | null;
  readonly bodySlotEquipmentId?: string;
  readonly handCapacity: number;
  readonly backpackCapacity: number;
  readonly actions: readonly ActionAvailability[];
}

export interface CharacterSheetProjectionInput {
  readonly definition: CharacterDefinition;
  readonly state: CharacterState;
  readonly inventory: InventoryState;
  readonly itemDefinitions: Readonly<Record<string, ItemDefinition>>;
  readonly activePlayerId?: string;
  readonly hasAccessibleMoves?: boolean;
  readonly hasFreeMove?: boolean;
  readonly hasAdjacentClosedDoor?: boolean;
  readonly hasValidAttackTarget?: boolean;
  readonly hasAllyInSameZone?: boolean;
  readonly canSearchDeck?: boolean;
}
