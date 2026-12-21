import { HERO_BOARD_SCALE, HERO_MANIFEST, resolveAssetUrl } from "../assets/assetManifest.ts";
import type { QuarterTurn, SurvivorDangerLevel, SurvivorModelSpec } from "./types";

import { DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS } from "../boardScale.ts";

/** Escala padrão do Contrato Compartilhado 3D (alinhada a boardScale.ts). */
export { DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS };

/** Cota Y onde a base circular de toda miniatura deve apoiar. */
export const MINIATURE_BASE_Y = 0;

/** Raio padrão da base circular das miniaturas em unidades Three.js (calibrado para ~1/3 da zona). */
export const DEFAULT_MINIATURE_BASE_RADIUS = 0.28;

/** Altura física da base circular (pedestal + anel do jogador). */
export const DEFAULT_MINIATURE_BASE_HEIGHT = 0.08;

/** Escala padrão das miniaturas. */
export const DEFAULT_SURVIVOR_SCALE = 1;

/** Distância máxima em pixels entre pointerDown e click para não conflitar com drag da câmera (C02). */
export const MAX_CLICK_POINTER_DELTA = 5;

/** Paleta de cores de identificação por jogador (alto contraste sobre tabuleiro medieval sombrio). */
export const DEFAULT_PLAYER_COLORS: readonly string[] = [
  "#d4a65a", // Ouro envelhecido
  "#2fb5a0", // Turquesa vigília
  "#c94a3c", // Carmesim ferro
  "#5e8fd9", // Azul cobalto
  "#a675d4", // Ametista sombria
  "#d98236", // Âmbar forja
];

/** Cores oficiais dos níveis de perigo (compatíveis com packages/engine/characters). */
export const DANGER_LEVEL_COLORS: Readonly<Record<SurvivorDangerLevel, string>> = {
  blue: "#3b82c4",
  yellow: "#d4a63a",
  orange: "#d97228",
  red: "#b8322a",
};

/** Durações padrão em milissegundos para animações visuais confirmadas pelo domínio. */
export const ANIMATION_DURATIONS_MS = {
  move: 380,
  attack: 420,
  interact: 360,
  damage: 440,
  defeated: 520,
} as const;

/**
 * Converte QuarterTurn (horário olhando de +Y para baixo) para rotation.y em Three.js.
 */
export function quarterTurnToRotationY(rotation: QuarterTurn): number {
  return rotation === 0 ? 0 : -(rotation * Math.PI) / 180;
}

function buildHeroGltfFields(heroId: string) {
  if (!(heroId in HERO_MANIFEST)) return {};
  const entry = HERO_MANIFEST[heroId];
  return {
    heroId,
    modelUrl: resolveAssetUrl(entry.path),
    animationUrl:
      entry.animationPath !== undefined && entry.animationPath.length > 0
        ? resolveAssetUrl(entry.animationPath)
        : undefined,
    presentationNodes: entry.presentationNodes,
    baseNodeName: entry.baseNodeName,
    modelScale: HERO_BOARD_SCALE,
  };
}

/**
 * Presets dos 6 heróis oficiais conectados aos GLBs em previews/herois/ e previews/animacoes/
 * (com fallback procedural automático em caso de indisponibilidade), preservando proporções relativas.
 */
export const SURVIVOR_MODEL_PRESETS: Readonly<Record<string, SurvivorModelSpec>> = {
  clovis: {
    modelId: "preset-clovis",
    archetype: "warrior",
    weapon: "shield_sword",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    ...buildHeroGltfFields("clovis"),
    palette: {
      primary: "#4b5058",
      secondary: "#523828",
      accent: "#7c2530",
      metal: "#8e969e",
      skin: "#d6a482",
      cloak: "#6b1f29",
    },
  },
  ann: {
    modelId: "preset-ann",
    archetype: "cleric",
    weapon: "sword",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    ...buildHeroGltfFields("ann"),
    palette: {
      primary: "#2c3340",
      secondary: "#dfd5c0",
      accent: "#9a7b4f",
      metal: "#7c848c",
      skin: "#d8ad8e",
      cloak: "#212733",
    },
  },
  nelly: {
    modelId: "preset-nelly",
    archetype: "duelist",
    weapon: "dagger",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    ...buildHeroGltfFields("nelly"),
    palette: {
      primary: "#422c23",
      secondary: "#e2d7c5",
      accent: "#b44e2a",
      metal: "#969ea6",
      skin: "#dbb090",
      cloak: "#7b5539",
    },
  },
  baldric: {
    modelId: "preset-baldric",
    archetype: "mage",
    weapon: "staff",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    ...buildHeroGltfFields("baldric"),
    palette: {
      primary: "#474f52",
      secondary: "#9d896b",
      accent: "#49c6b6",
      metal: "#767d82",
      skin: "#d5a989",
      cloak: "#373e42",
    },
  },
  samson: {
    modelId: "preset-samson",
    archetype: "smith",
    weapon: "hammer",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    ...buildHeroGltfFields("samson"),
    palette: {
      primary: "#35383d",
      secondary: "#4c3424",
      accent: "#c98838",
      metal: "#676e75",
      skin: "#d09b74",
      cloak: "#2a2c30",
    },
  },
  silas: {
    modelId: "preset-silas",
    archetype: "ranger",
    weapon: "bow",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    ...buildHeroGltfFields("silas"),
    palette: {
      primary: "#a48353",
      secondary: "#51443a",
      accent: "#cfad70",
      metal: "#a69a8b",
      skin: "#d7a480",
      cloak: "#6d562e",
    },
  },
  ranger: {
    modelId: "preset-ranger",
    archetype: "ranger",
    weapon: "bow",
    baseRadius: DEFAULT_MINIATURE_BASE_RADIUS,
    modelScale: 0.97,
    palette: {
      primary: "#25443a",
      secondary: "#4f3826",
      accent: "#c9a04e",
      metal: "#6f777e",
      skin: "#d4a684",
      cloak: "#1b332b",
    },
  },
};
