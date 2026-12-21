import type { GrimoireCatalogCounts } from "./types.ts";

/**
 * Contagens conhecidas dos catálogos pesados do Grimório para exibir badges
 * e metadados da aba de Regras sem importar estaticamente os ~547 KB de dados.
 * Validado em tempo de teste contra os catálogos reais em grimoire-lazy-loader.test.ts.
 */
export const GRIMOIRE_CATALOG_COUNTS: GrimoireCatalogCounts = {
  enemies: 122,
  enemiesWithArt: 105,
  survivors: 374,
  survivorsWithArt: 324,
  expansions: 71,
  uniquePdfFiles: 11,
  boxesWithPtBrGuide: 29,
} as const;
