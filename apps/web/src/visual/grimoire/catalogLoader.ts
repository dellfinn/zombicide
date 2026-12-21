import type {
  GrimoireEnemyEntry,
  GrimoireExpansionBundle,
  GrimoireFullSurvivorEntry,
  GrimoireSurvivorEntry,
} from "./types.ts";

const enemyCache = new Map<string, readonly GrimoireEnemyEntry[]>();
const enemyInFlight = new Map<string, Promise<readonly GrimoireEnemyEntry[]>>();

const survivorCache = new Map<string, readonly GrimoireFullSurvivorEntry[]>();
const survivorInFlight = new Map<string, Promise<readonly GrimoireFullSurvivorEntry[]>>();

let expansionCache: GrimoireExpansionBundle | null = null;
let expansionInFlight: Promise<GrimoireExpansionBundle> | null = null;

function buildSurvivorCacheKey(baseUrl: string, hasPlayableOverlay: boolean): string {
  return `${baseUrl}::${hasPlayableOverlay ? "playable" : "raw"}`;
}

export function getCachedEnemyCatalog(baseUrl = "/"): readonly GrimoireEnemyEntry[] | null {
  return enemyCache.get(baseUrl) ?? null;
}

export function getCachedSurvivorCatalog(
  baseUrl = "/",
  hasPlayableOverlay = false,
): readonly GrimoireFullSurvivorEntry[] | null {
  return survivorCache.get(buildSurvivorCacheKey(baseUrl, hasPlayableOverlay)) ?? null;
}

export function getCachedExpansionCatalog(): GrimoireExpansionBundle | null {
  return expansionCache;
}

export function clearGrimoireCatalogCache(): void {
  enemyCache.clear();
  enemyInFlight.clear();
  survivorCache.clear();
  survivorInFlight.clear();
  expansionCache = null;
  expansionInFlight = null;
}

export function loadEnemyCatalog(baseUrl = "/"): Promise<readonly GrimoireEnemyEntry[]> {
  const cached = enemyCache.get(baseUrl);
  if (cached) return Promise.resolve(cached);

  const pending = enemyInFlight.get(baseUrl);
  if (pending) return pending;

  const promise = import("./enemyCardCatalog.ts")
    .then(({ ENEMY_CARD_CATALOG, ENEMY_CATEGORY_LABELS, resolveEnemyCardImageUrl }) => {
      const entries: readonly GrimoireEnemyEntry[] = ENEMY_CARD_CATALOG.map((entry) => {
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
      enemyCache.set(baseUrl, entries);
      enemyInFlight.delete(baseUrl);
      return entries;
    })
    .catch((err) => {
      enemyInFlight.delete(baseUrl);
      throw err;
    });

  enemyInFlight.set(baseUrl, promise);
  return promise;
}

export function loadSurvivorCatalog(
  baseUrl = "/",
  playableSurvivors: readonly GrimoireSurvivorEntry[] = [],
): Promise<readonly GrimoireFullSurvivorEntry[]> {
  const key = buildSurvivorCacheKey(baseUrl, playableSurvivors.length > 0);
  const cached = survivorCache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = survivorInFlight.get(key);
  if (pending) return pending;

  const playableById = new Map(playableSurvivors.map((s) => [s.id, s]));

  const promise = import("./survivorCardCatalog.ts")
    .then(({ SURVIVOR_CARD_CATALOG, formatSurvivorSkillId, resolveSurvivorCardImageUrl }) => {
      const entries: readonly GrimoireFullSurvivorEntry[] = SURVIVOR_CARD_CATALOG.map((entry) => {
        const playable = entry.isBlackPlagueCore ? playableById.get(entry.id) : undefined;
        const catalogUrl = resolveSurvivorCardImageUrl(entry, baseUrl);
        const playablePortrait =
          playable?.portraitUrl !== undefined && playable.portraitUrl !== ""
            ? playable.portraitUrl
            : null;
        const imageUrl = catalogUrl ?? playablePortrait;
        const rawRole =
          playable?.role ?? (entry.role ? entry.role.replaceAll(";", " · ") : "Sobrevivente");
        const bodySpec =
          playable?.bodySpecialization ??
          (entry.body ? formatSurvivorSkillId(entry.body) : "Armadura");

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
      survivorCache.set(key, entries);
      survivorInFlight.delete(key);
      return entries;
    })
    .catch((err) => {
      survivorInFlight.delete(key);
      throw err;
    });

  survivorInFlight.set(key, promise);
  return promise;
}

export function loadExpansionCatalog(): Promise<GrimoireExpansionBundle> {
  if (expansionCache) return Promise.resolve(expansionCache);
  if (expansionInFlight) return expansionInFlight;

  const promise = import("./unifiedExpansionCatalog.ts")
    .then(
      ({
        UNIFIED_BOX_CATEGORY_LABELS,
        UNIFIED_CATALOG_SUMMARY,
        UNIFIED_EXPANSION_CATALOG,
        UNIFIED_MANUAL_KIND_LABELS,
      }) => {
        const bundle: GrimoireExpansionBundle = {
          entries: UNIFIED_EXPANSION_CATALOG,
          meta: {
            categoryLabels: UNIFIED_BOX_CATEGORY_LABELS,
            manualKindLabels: UNIFIED_MANUAL_KIND_LABELS,
            summary: UNIFIED_CATALOG_SUMMARY,
          },
        };
        expansionCache = bundle;
        expansionInFlight = null;
        return bundle;
      },
    )
    .catch((err) => {
      expansionInFlight = null;
      throw err;
    });

  expansionInFlight = promise;
  return promise;
}
