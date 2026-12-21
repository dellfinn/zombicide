import type { EquipmentAssetId } from "../assets/assetManifest.ts";

export type StudioEquipmentCategoryId = "melee" | "ranged" | "magic" | "defense";

export type StudioEquipmentId =
  | "adaga"
  | "espada-curta"
  | "espada"
  | "espada-longa"
  | "machado"
  | "machado-duplo"
  | "martelo"
  | "arco-curto"
  | "arco-longo"
  | "besta"
  | "besta-de-mao"
  | "besta-de-repeticao"
  | "besta-orc"
  | "pergaminho-feitico"
  | "pergaminho-encantamento"
  | "pergaminho"
  | "grimorio"
  | "grimorio-azul"
  | "escudo"
  | "tocha"
  | "bilis-de-dragao"
  | "armadura-de-couro"
  | "cota-de-malha"
  | "armadura-de-placas";

export interface StudioEquipmentCategory {
  readonly id: StudioEquipmentCategoryId;
  readonly label: string;
}

export interface StudioEquipmentOption {
  readonly id: StudioEquipmentId;
  readonly label: string;
  readonly category: StudioEquipmentCategoryId;
  readonly categoryLabel: string;
  readonly fallbackAssetId: EquipmentAssetId;
  readonly engineItemId: string;
  readonly slotKind: "hand" | "armor";
}

export interface StudioEquipmentGroup {
  readonly id: StudioEquipmentCategoryId;
  readonly label: string;
  readonly options: readonly StudioEquipmentOption[];
}

export const STUDIO_EQUIPMENT_CATEGORIES: readonly StudioEquipmentCategory[] = [
  { id: "melee", label: "Corpo a corpo" },
  { id: "ranged", label: "Arcos & Bestas" },
  { id: "magic", label: "Magia & Pergaminhos" },
  { id: "defense", label: "Escudo & Itens" },
];

const CATEGORY_LABEL_BY_ID: Readonly<Record<StudioEquipmentCategoryId, string>> = {
  melee: "Corpo a corpo",
  ranged: "Arcos & Bestas",
  magic: "Magia & Pergaminhos",
  defense: "Escudo & Itens",
};

function eq(
  id: StudioEquipmentId,
  label: string,
  category: StudioEquipmentCategoryId,
  fallbackAssetId: EquipmentAssetId,
  engineItemId: string,
  slotKind: "hand" | "armor" = "hand",
): StudioEquipmentOption {
  return {
    id,
    label,
    category,
    categoryLabel: CATEGORY_LABEL_BY_ID[category],
    fallbackAssetId,
    engineItemId,
    slotKind,
  };
}

export const STUDIO_EQUIPMENT_OPTIONS: readonly StudioEquipmentOption[] = [
  eq("adaga", "Adaga", "melee", "adaga", "dagger"),
  eq("espada-curta", "Espada Curta", "melee", "espada-curta", "short_sword"),
  eq("espada", "Espada", "melee", "espada", "sword"),
  eq("espada-longa", "Espada Longa", "melee", "espada", "great_sword"),
  eq("machado", "Machado", "melee", "machado", "axe"),
  eq("machado-duplo", "Machado Duplo", "melee", "machado-duplo", "great_axe"),
  eq("martelo", "Martelo", "melee", "martelo", "hammer"),
  eq("arco-curto", "Arco Curto", "ranged", "arco-curto", "short_bow"),
  eq("arco-longo", "Arco Longo", "ranged", "arco-longo", "longbow"),
  eq("besta", "Besta", "ranged", "besta", "crossbow"),
  eq("besta-de-mao", "Besta de Mão", "ranged", "besta-de-mao", "hand_crossbow"),
  eq(
    "besta-de-repeticao",
    "Besta de Repetição",
    "ranged",
    "besta-de-repeticao",
    "repeating_crossbow",
  ),
  eq("besta-orc", "Besta Orc", "ranged", "besta-orc", "orcish_crossbow"),
  eq("pergaminho-feitico", "Pergaminho de Feitiço", "magic", "pergaminho", "fireball"),
  eq("pergaminho-encantamento", "Pergaminho de Encantamento", "magic", "pergaminho", "healing"),
  eq("pergaminho", "Pergaminho", "magic", "pergaminho", "healing"),
  eq("grimorio", "Grimório", "magic", "grimorio", "fireball"),
  eq("grimorio-azul", "Grimório Azul", "magic", "grimorio-azul", "mana_blast"),
  eq("escudo", "Escudo", "defense", "escudo", "shield"),
  eq("tocha", "Tocha", "defense", "tocha", "torch"),
  eq("bilis-de-dragao", "Bilis de Dragão", "defense", "bilis-de-dragao", "dragon_bile"),
  eq(
    "armadura-de-couro",
    "Armadura de Couro",
    "defense",
    "armadura-de-couro",
    "leather_armor",
    "armor",
  ),
  eq("cota-de-malha", "Cota de Malha", "defense", "cota-de-malha", "chainmail", "armor"),
  eq(
    "armadura-de-placas",
    "Armadura de Placas",
    "defense",
    "armadura-de-placas",
    "plate_armor",
    "armor",
  ),
];

export const STUDIO_EQUIPMENT_GROUPS: readonly StudioEquipmentGroup[] =
  STUDIO_EQUIPMENT_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    options: STUDIO_EQUIPMENT_OPTIONS.filter((opt) => opt.category === category.id),
  }));
