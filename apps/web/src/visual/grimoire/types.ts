import type { EnemyCardCategory, EnemyCardStats } from "./enemyCardCatalog";
import type { SurvivorCatalogSkills } from "./survivorCardCatalog";
import type {
  UnifiedBoxCategory,
  UnifiedExpansionEntry,
  UnifiedManualKind,
} from "./unifiedExpansionCatalog";

export type GrimoireTab = "equipment" | "zombies" | "survivors" | "expansions" | "rules";

export type GrimoireEquipmentCategory = "all" | "melee" | "ranged" | "spell" | "armor" | "utility";

export type GrimoireEnemyFilter = "all" | "black_plague" | EnemyCardCategory | "spawn_deck";

export type GrimoireSurvivorFilter =
  | "all"
  | "playable"
  | "black_plague"
  | "with_art"
  | "core_boxes"
  | "special_guests";

export type GrimoireExpansionFilter = "all" | "has_pdf" | "has_guide" | UnifiedBoxCategory;

export interface GrimoireEquipmentEntry {
  readonly code: string;
  readonly namePt: string;
  readonly nameEn: string;
  readonly imageUrl: string;
  readonly category: Exclude<GrimoireEquipmentCategory, "all">;
  readonly categoryLabel: string;
  readonly range: string;
  readonly dice: string;
  readonly accuracy: string;
  readonly damage: string;
  readonly specialTag: string | null;
  readonly slotLabel: string;
  readonly rulesText: string;
}

export interface GrimoireEnemyEntry {
  readonly id: string;
  readonly slug: string;
  readonly namePt: string;
  readonly nameEn: string;
  readonly category: EnemyCardCategory;
  readonly categoryLabel: string;
  readonly sets: readonly string[];
  readonly isBlackPlague: boolean;
  readonly stats: EnemyCardStats;
  readonly rulesPt: string;
  readonly rulesEn: string;
  readonly imageUrl: string | null;
  readonly hasArt: boolean;
}

export interface GrimoireZombieCardEntry {
  readonly code: string;
  readonly namePt: string;
  readonly nameEn: string;
  readonly kindLabel: string;
  readonly summary: string;
  readonly imageUrl: string;
}

export interface GrimoireSurvivorEntry {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
  readonly portraitUrl: string;
  readonly idCardUrl: string;
  readonly bodySpecialization: string;
  readonly startingWeapons: string;
  readonly skills: readonly {
    readonly unlockAt: string;
    readonly name: string;
    readonly description: string;
  }[];
}

export interface GrimoireFullSurvivorEntry {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly set: string;
  readonly role: string;
  readonly summary: string;
  readonly bodySpecialization: string;
  readonly startingWeapons: string | null;
  readonly isPlayable: boolean;
  readonly isBlackPlague: boolean;
  readonly isBlackPlagueCore: boolean;
  readonly isBlackPlagueUltimate: boolean;
  readonly imageUrl: string | null;
  readonly hasArt: boolean;
  readonly skills: SurvivorCatalogSkills;
  readonly playableSkills: readonly {
    readonly unlockAt: string;
    readonly name: string;
    readonly description: string;
  }[];
}

export interface GrimoireRuleSection {
  readonly id: string;
  readonly title: string;
  readonly bullets: readonly string[];
}

export interface GrimoireExpansionMeta {
  readonly categoryLabels: Readonly<Record<UnifiedBoxCategory, string>>;
  readonly manualKindLabels: Readonly<Record<UnifiedManualKind, string>>;
  readonly summary: {
    readonly totalBoxes: number;
    readonly totalImagesCounted: number;
    readonly uniquePdfFiles: number;
    readonly digitalTextPdfs: number;
    readonly scanPdfsNeedingOcr: number;
    readonly boxesWithPtBrGuide: number;
  };
}

export interface GrimoireExpansionBundle {
  readonly entries: readonly UnifiedExpansionEntry[];
  readonly meta: GrimoireExpansionMeta;
}

export interface GrimoireCatalogCounts {
  readonly enemies: number;
  readonly enemiesWithArt: number;
  readonly survivors: number;
  readonly survivorsWithArt: number;
  readonly expansions: number;
  readonly uniquePdfFiles: number;
  readonly boxesWithPtBrGuide: number;
}
