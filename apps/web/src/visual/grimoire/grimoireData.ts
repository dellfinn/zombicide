import {
  ENEMY_CARD_CATALOG,
  ENEMY_CATEGORY_LABELS,
  resolveEnemyCardImageUrl,
} from "./enemyCardCatalog";
import {
  SURVIVOR_CARD_CATALOG,
  formatSurvivorSkillId,
  resolveSurvivorCardImageUrl,
} from "./survivorCardCatalog";
import {
  UNIFIED_BOX_CATEGORY_LABELS,
  UNIFIED_CATALOG_SUMMARY,
  UNIFIED_EXPANSION_CATALOG,
  UNIFIED_MANUAL_KIND_LABELS,
  type UnifiedExpansionEntry,
} from "./unifiedExpansionCatalog";
import { buildGrimoireRuleSections, buildGrimoireSurvivorEntries } from "./lightweightData";
import type { GrimoireEnemyEntry, GrimoireFullSurvivorEntry, GrimoireRuleSection } from "./types";

export {
  buildGrimoireEquipmentEntries,
  buildGrimoireSurvivorEntries,
  buildGrimoireZombieEntries,
} from "./lightweightData";

export type {
  GrimoireEnemyEntry,
  GrimoireEnemyFilter,
  GrimoireEquipmentCategory,
  GrimoireEquipmentEntry,
  GrimoireExpansionFilter,
  GrimoireFullSurvivorEntry,
  GrimoireRuleSection,
  GrimoireSurvivorEntry,
  GrimoireSurvivorFilter,
  GrimoireZombieCardEntry,
} from "./types";

export function buildGrimoireEnemyEntries(baseUrl = "/"): readonly GrimoireEnemyEntry[] {
  return ENEMY_CARD_CATALOG.map((entry) => {
    const imageUrl = resolveEnemyCardImageUrl(entry, baseUrl);
    return {
      id: entry.id,
      slug: entry.slug,
      namePt: entry.namePt,
      nameEn: entry.nameEn,
      category: entry.category,
      categoryLabel: ENEMY_CATEGORY_LABELS[entry.category],
      sets: entry.sets,
      isBlackPlague: entry.isBlackPlague,
      stats: entry.stats,
      rulesPt: entry.rulesPt,
      rulesEn: entry.rulesEn,
      imageUrl,
      hasArt: imageUrl !== null,
    };
  });
}

export function buildGrimoireFullSurvivorEntries(
  baseUrl = "/",
): readonly GrimoireFullSurvivorEntry[] {
  const playableList = buildGrimoireSurvivorEntries();
  const playableById = new Map(playableList.map((s) => [s.id, s]));

  return SURVIVOR_CARD_CATALOG.map((entry) => {
    const playable = entry.isBlackPlagueCore ? playableById.get(entry.id) : undefined;
    const catalogUrl = resolveSurvivorCardImageUrl(entry, baseUrl);
    const portraitUrl = playable?.portraitUrl;
    const imageUrl =
      catalogUrl ?? (portraitUrl !== undefined && portraitUrl !== "" ? portraitUrl : null);
    const rawRole =
      playable?.role ?? (entry.role ? entry.role.replaceAll(";", " · ") : "Sobrevivente");
    const bodySpec =
      playable?.bodySpecialization ?? (entry.body ? formatSurvivorSkillId(entry.body) : "Armadura");

    return {
      id: entry.id,
      slug: entry.slug,
      name: entry.name,
      set: entry.set,
      role: rawRole,
      summary: playable?.summary ?? `Sobrevivente da caixa ${entry.set}.`,
      bodySpecialization: bodySpec,
      startingWeapons: playable?.startingWeapons ?? null,
      isPlayable: Boolean(playable),
      isBlackPlague: entry.isBlackPlague,
      isBlackPlagueCore: entry.isBlackPlagueCore,
      isBlackPlagueUltimate: entry.isBlackPlagueUltimate,
      imageUrl,
      hasArt: imageUrl !== null,
      skills: {
        blue: entry.skills.blue.map(formatSurvivorSkillId),
        yellow: entry.skills.yellow.map(formatSurvivorSkillId),
        orange: entry.skills.orange.map(formatSurvivorSkillId),
        red: entry.skills.red.map(formatSurvivorSkillId),
      },
      playableSkills: playable?.skills ?? [],
    };
  });
}

export function buildGrimoireExpansionEntries(): readonly UnifiedExpansionEntry[] {
  return UNIFIED_EXPANSION_CATALOG;
}

export const GRIMOIRE_EXPANSION_META = {
  categoryLabels: UNIFIED_BOX_CATEGORY_LABELS,
  manualKindLabels: UNIFIED_MANUAL_KIND_LABELS,
  summary: UNIFIED_CATALOG_SUMMARY,
} as const;

export const GRIMOIRE_RULE_SECTIONS: readonly GrimoireRuleSection[] = buildGrimoireRuleSections({
  enemies: ENEMY_CARD_CATALOG.length,
  enemiesWithArt: ENEMY_CARD_CATALOG.filter((e) => e.imagePath !== null).length,
  survivors: SURVIVOR_CARD_CATALOG.length,
  survivorsWithArt: SURVIVOR_CARD_CATALOG.filter((s) => s.imagePath !== null).length,
  expansions: UNIFIED_CATALOG_SUMMARY.totalBoxes,
  uniquePdfFiles: UNIFIED_CATALOG_SUMMARY.uniquePdfFiles,
  boxesWithPtBrGuide: UNIFIED_CATALOG_SUMMARY.boxesWithPtBrGuide,
});
