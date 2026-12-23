import type { AssetManifestEntry } from "./manifestTypes.ts";

/** Escala uniforme para os 6 heróis em unidades do tabuleiro (calibrada para DEFAULT_TILE_SIZE = 5, ~0.75–0.83 u). */
export const HERO_BOARD_SCALE = 0.43;

/** Escala uniforme para inimigos em unidades do tabuleiro (mantém Abominação 2.52m > Lerdo 1.75m). */
export const ENEMY_BOARD_SCALE = 0.41;

export const HERO_MANIFEST: Readonly<Record<string, AssetManifestEntry>> = {
  baldric: {
    id: "baldric",
    path: "herois/baldric.glb",
    category: "hero",
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/baldric.glb",
    presentationNodes: ["Espada", "Cajado"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand", "Spine"],
    fallbackId: "preset-baldric",
    heightMeters: 1.82,
  },
  ann: {
    id: "ann",
    path: "herois/ann.glb",
    category: "hero",
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/ann.glb",
    presentationNodes: ["Espada", "Espada_2"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand", "Spine"],
    fallbackId: "preset-ann",
    heightMeters: 1.76,
  },
  silas: {
    id: "silas",
    path: "herois/silas.glb",
    category: "hero",
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/silas.glb",
    presentationNodes: ["Espada", "Arco", "Aljava"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand", "Spine"],
    fallbackId: "preset-silas",
    heightMeters: 1.92,
  },
  nelly: {
    id: "nelly",
    path: "herois/nelly.glb",
    category: "hero",
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/nelly.glb",
    presentationNodes: ["Espada"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand", "Spine"],
    fallbackId: "preset-nelly",
    heightMeters: 1.75,
  },
  samson: {
    id: "samson",
    path: "herois/samson.glb",
    category: "hero",
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/samson.glb",
    presentationNodes: ["Martelo"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand", "Spine"],
    fallbackId: "preset-samson",
    heightMeters: 1.37,
  },
  clovis: {
    id: "clovis",
    path: "herois/clovis.glb",
    category: "hero",
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/clovis.glb",
    presentationNodes: ["Espada", "Espada_2"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand", "Spine"],
    fallbackId: "preset-clovis",
    heightMeters: 1.88,
  },
};

function createEnemyVariantEntry(
  id: string,
  animationPath: string,
  fallbackId: string,
  heightMeters: number,
  options?: { readonly baseNodeName?: string },
): AssetManifestEntry {
  return {
    id,
    path: `variantes/${id}.glb`,
    category: "enemy_variant",
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath,
    ...(options?.baseNodeName !== undefined ? { baseNodeName: options.baseNodeName } : {}),
    fallbackId,
    heightMeters,
  };
}

const LERDO_BATCH_VARIANT_IDS = [
  "lerdo-01",
  "lerdo-02",
  "lerdo-03",
  "lerdo-04",
  "lerdo-05",
  "lerdo-v1",
  "lerdo-v3",
] as const;

const CORREDOR_BATCH_VARIANT_IDS = [
  "corredor-02",
  "corredor-03",
  "corredor-04",
  "corredor-05",
  "corredor-v1",
  "corredor-v2",
  "corredor-v3",
  "corredor-v4",
  "corredor-v5",
] as const;

const BALOFO_BATCH_VARIANT_IDS = [
  "balofo-01",
  "balofo-02",
  "balofo-03",
  "balofo-04",
  "balofo-05",
  "balofo-v1",
  "balofo-v2",
  "balofo-v3",
  "balofo-v4",
] as const;

const ABOMINACAO_BATCH_VARIANT_IDS = [
  "abominacao-01",
  "abominacao-02",
  "abominacao-03",
  "abominacao-04",
  "abominacao-05",
] as const;

export const ENEMY_MANIFEST: Readonly<Record<string, AssetManifestEntry>> = {
  lerdo: {
    id: "lerdo",
    path: "inimigos/lerdo.glb",
    category: "enemy",
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/lerdo.glb",
    baseNodeName: "Base",
    variants: ["lerdo", ...LERDO_BATCH_VARIANT_IDS],
    fallbackId: "walker",
    heightMeters: 1.75,
  },
  ...Object.fromEntries(
    LERDO_BATCH_VARIANT_IDS.map((id) => [
      id,
      createEnemyVariantEntry(id, "animacoes/lerdo.glb", "walker", 1.75),
    ]),
  ),
  corredor: {
    id: "corredor",
    path: "inimigos/corredor.glb",
    category: "enemy",
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/lerdo.glb",
    variants: ["corredor", ...CORREDOR_BATCH_VARIANT_IDS],
    fallbackId: "runner",
    heightMeters: 1.75,
  },
  ...Object.fromEntries(
    CORREDOR_BATCH_VARIANT_IDS.map((id) => [
      id,
      createEnemyVariantEntry(id, "animacoes/lerdo.glb", "runner", 1.75),
    ]),
  ),
  balofo: {
    id: "balofo",
    path: "inimigos/balofo.glb",
    category: "enemy",
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/balofo.glb",
    baseNodeName: "Base",
    variants: ["balofo", ...BALOFO_BATCH_VARIANT_IDS],
    fallbackId: "fatty",
    heightMeters: 1.89,
  },
  ...Object.fromEntries(
    BALOFO_BATCH_VARIANT_IDS.map((id) => [
      id,
      createEnemyVariantEntry(id, "animacoes/balofo.glb", "fatty", 1.89),
    ]),
  ),
  abominacao: {
    id: "abominacao",
    path: "inimigos/abominacao.glb",
    category: "enemy",
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/abominacao.glb",
    baseNodeName: "Base",
    variants: ["abominacao", ...ABOMINACAO_BATCH_VARIANT_IDS],
    fallbackId: "abomination",
    heightMeters: 2.52,
  },
  ...Object.fromEntries(
    ABOMINACAO_BATCH_VARIANT_IDS.map((id) => [
      id,
      createEnemyVariantEntry(id, "animacoes/abominacao.glb", "abomination", 2.45),
    ]),
  ),
  necromante: {
    id: "necromante",
    path: "inimigos/necromante.glb",
    category: "enemy",
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: "animacoes/necromante.glb",
    presentationNodes: ["Cajado", "Caveira"],
    baseNodeName: "Base",
    equipmentNodes: ["RightHand", "LeftHand"],
    fallbackId: "necromancer",
    heightMeters: 1.88,
  },
};
