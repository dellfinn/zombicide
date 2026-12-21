import { DEFAULT_EQUIPMENT_ATTACHMENTS } from "../equipment/attachmentConfig.ts";
import {
  ALL_ASSET_MANIFEST_ENTRIES,
  ANIMATION_MANIFEST,
  ENEMY_MANIFEST,
  ENVIRONMENT_MANIFEST,
  EQUIPMENT_MANIFEST,
  HERO_MANIFEST,
  PIECE_MANIFEST,
  resolveAssetUrl,
  type AnimationAssetId,
  type AssetManifestEntry,
  type EnvironmentAssetId,
  type EquipmentAssetId,
} from "./assetManifest.ts";

/**
 * Hash FNV-1a 32-bit determinístico para seleção estável de variantes visuais
 * (mesmo resultado entre clientes multiplayer, recarregamentos e reconexões).
 */
export function stableHash32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.codePointAt(i) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const ENEMY_TYPE_TO_BASE_ID: Readonly<Record<string, string>> = {
  walker: "lerdo",
  runner: "corredor",
  fatty: "balofo",
  abomination: "abominacao",
  necromancer: "necromante",
};

const NECROMANCER_PORTAL_VARIANTS = [
  "portal-necromante-roxo",
  "portal-necromante-azul",
  "portal-necromante-vinho",
  "portal-necromante-marrom",
  "portal-necromante-cinza",
  "portal-necromante-castanho-claro",
] as const;

const EQUIPMENT_MANIFEST_BY_KEY = new Map<string, AssetManifestEntry>(
  Object.entries(EQUIPMENT_MANIFEST),
);

const EQUIPMENT_ATTACHMENTS_BY_ID = new Map<
  string,
  (typeof DEFAULT_EQUIPMENT_ATTACHMENTS)[EquipmentAssetId]
>(Object.entries(DEFAULT_EQUIPMENT_ATTACHMENTS));

export function getHeroAsset(characterId: string): AssetManifestEntry | undefined {
  const key = characterId.trim().toLowerCase();
  return HERO_MANIFEST[key];
}

export function resolveEnemyVariantAsset(
  enemyTypeId: string,
  entityId: string,
  matchSeed = "vigilia",
): AssetManifestEntry | undefined {
  const normalizedType = enemyTypeId.trim().toLowerCase();
  const baseId = ENEMY_TYPE_TO_BASE_ID[normalizedType] ?? normalizedType;
  const baseEntry: AssetManifestEntry | undefined = ENEMY_MANIFEST[baseId];
  if (baseEntry === undefined) return undefined;

  const pool = baseEntry.variants;
  if (!pool || pool.length <= 1) {
    return baseEntry;
  }

  const index = stableHash32(`${matchSeed}:${normalizedType}:${entityId}`) % pool.length;
  const chosenId = pool[index];
  return (chosenId !== undefined ? ENEMY_MANIFEST[chosenId] : undefined) ?? baseEntry;
}

export function getNecromancerPortalAsset(
  portalId: string,
  matchSeed = "vigilia",
): AssetManifestEntry {
  const index =
    stableHash32(`${matchSeed}:portal:${portalId}`) % NECROMANCER_PORTAL_VARIANTS.length;
  const key = NECROMANCER_PORTAL_VARIANTS[index] ?? "portal-necromante-roxo";
  return PIECE_MANIFEST[key];
}

export function getDoorPieceAsset(
  color: "neutral" | "blue" | "green" = "neutral",
  opened = false,
): AssetManifestEntry {
  const colorKey = color === "blue" ? "azul" : color === "green" ? "verde" : "neutra";
  const stateKey = opened ? "aberta" : "fechada";
  return PIECE_MANIFEST[`porta-${colorKey}-${stateKey}`];
}

export function getCryptPieceAsset(
  color: "yellow" | "violet" = "yellow",
  opened = false,
): AssetManifestEntry {
  const colorKey = color === "violet" ? "violeta" : "amarela";
  const stateKey = opened ? "aberta" : "fechada";
  return PIECE_MANIFEST[`cripta-${colorKey}-${stateKey}`];
}

export function getSpawnPieceAsset(color: "red" | "blue" | "green" = "red"): AssetManifestEntry {
  const colorKey = color === "blue" ? "azul" : color === "green" ? "verde" : "vermelho";
  return PIECE_MANIFEST[`surgimento-${colorKey}`];
}

export function getObjectivePieceAsset(
  color: "red" | "blue" | "green" = "red",
): AssetManifestEntry {
  const colorKey = color === "blue" ? "azul" : color === "green" ? "verde" : "vermelho";
  return PIECE_MANIFEST[`objetivo-${colorKey}`];
}

export function getSpecialObjectivePieceAsset(kind: "black_book" | "beacon"): AssetManifestEntry {
  return kind === "black_book"
    ? PIECE_MANIFEST["objetivo-livro-negro"]
    : PIECE_MANIFEST["farol-vigilia"];
}

export function getPieceAsset(pieceId: string): AssetManifestEntry | undefined {
  return PIECE_MANIFEST[pieceId];
}

const ENGINE_ITEM_TO_EQUIPMENT_ASSET: Readonly<Record<string, EquipmentAssetId>> = {
  sword: "espada",
  great_sword: "espada-longa",
  "espada-longa": "espada-longa",
  espada_longa: "espada-longa",
  espada: "espada",
  short_sword: "espada-curta",
  "espada-curta": "espada-curta",
  dagger: "adaga",
  adaga: "adaga",
  axe: "machado",
  battle_axe: "machado",
  machado: "machado",
  great_axe: "machado-duplo",
  double_axe: "machado-duplo",
  "machado-duplo": "machado-duplo",
  hammer: "martelo",
  warhammer: "martelo",
  martelo: "martelo",
  short_bow: "arco-curto",
  "arco-curto": "arco-curto",
  longbow: "arco-longo",
  long_bow: "arco-longo",
  bow: "arco-longo",
  "arco-longo": "arco-longo",
  crossbow: "besta",
  besta: "besta",
  hand_crossbow: "besta-de-mao",
  "besta-de-mao": "besta-de-mao",
  repeating_crossbow: "besta-de-repeticao",
  "besta-de-repeticao": "besta-de-repeticao",
  orcish_crossbow: "besta-orc",
  "besta-orc": "besta-orc",
  arrow: "flecha",
  plenty_of_arrows: "flecha",
  flecha: "flecha",
  bolt: "virote",
  plenty_of_bolts: "virote",
  virote: "virote",
  buckler: "escudo",
  shield: "escudo",
  escudo: "escudo",
  leather_armor: "armadura-de-couro",
  "armadura-de-couro": "armadura-de-couro",
  plate_armor: "armadura-de-placas",
  "armadura-de-placas": "armadura-de-placas",
  chainmail: "cota-de-malha",
  chainmail_armor: "cota-de-malha",
  "cota-de-malha": "cota-de-malha",
  fireball: "pergaminho-feitico",
  fire_bolt: "pergaminho-feitico",
  death_strike: "pergaminho-feitico",
  inferno: "pergaminho-feitico",
  lightning_bolt: "pergaminho-feitico",
  mana_blast: "pergaminho-feitico",
  "pergaminho-feitico": "pergaminho-feitico",
  pergaminho_feitico: "pergaminho-feitico",
  grimorio: "grimorio",
  "grimorio-azul": "grimorio-azul",
  healing: "pergaminho-encantamento",
  invisibility: "pergaminho-encantamento",
  repulse: "pergaminho-encantamento",
  speed: "pergaminho-encantamento",
  "pergaminho-encantamento": "pergaminho-encantamento",
  pergaminho_encantamento: "pergaminho-encantamento",
  scroll: "pergaminho",
  pergaminho: "pergaminho",
  torch: "tocha",
  tocha: "tocha",
  dragon_bile: "bilis-de-dragao",
  "bilis-de-dragao": "bilis-de-dragao",
  water: "agua",
  agua: "agua",
  apples: "macas",
  macas: "macas",
  salted_meat: "carne-seca",
  "carne-seca": "carne-seca",
  bread: "pao",
  pao: "pao",
  supplies: "suprimentos",
  suprimentos: "suprimentos",
};

export function getEquipmentAsset(itemDefinitionId: string): AssetManifestEntry | undefined {
  const key = itemDefinitionId.trim().toLowerCase();
  const mapped =
    ENGINE_ITEM_TO_EQUIPMENT_ASSET[key] ?? ENGINE_ITEM_TO_EQUIPMENT_ASSET[key.replaceAll("-", "_")];
  if (mapped !== undefined) {
    return EQUIPMENT_MANIFEST[mapped];
  }
  return EQUIPMENT_MANIFEST_BY_KEY.get(key);
}

export function equippedModels(inventory?: {
  hands: readonly { definitionId: string }[];
  armor?: { definitionId: string } | null;
}): string[] {
  const hands = inventory?.hands.map((item) => item.definitionId) ?? [];
  const armor = inventory?.armor?.definitionId;
  if (
    armor !== undefined &&
    armor.length > 0 &&
    getEquipmentAsset(armor)?.id === "escudo" &&
    hands.length < 2
  ) {
    const firstHand = hands[0];
    const first = firstHand !== undefined ? getEquipmentAsset(firstHand)?.id : undefined;
    if (first === undefined || EQUIPMENT_ATTACHMENTS_BY_ID.get(first)?.boneName !== "LeftHand") {
      hands.push(armor);
    }
  }
  return hands;
}

export function getEnvironmentAsset(id: EnvironmentAssetId): AssetManifestEntry {
  return ENVIRONMENT_MANIFEST[id];
}

export function getAnimationAsset(id: AnimationAssetId): AssetManifestEntry {
  return ANIMATION_MANIFEST[id];
}

export function listAllManifestPaths(): readonly string[] {
  return ALL_ASSET_MANIFEST_ENTRIES.map((entry) => entry.path);
}

export function resolveEntryUrls(
  entry: AssetManifestEntry,
  baseUrl?: string,
): { readonly modelUrl: string; readonly animationUrl?: string } {
  return {
    modelUrl: resolveAssetUrl(entry.path, baseUrl),
    animationUrl:
      entry.animationPath !== undefined && entry.animationPath.length > 0
        ? resolveAssetUrl(entry.animationPath, baseUrl)
        : undefined,
  };
}
