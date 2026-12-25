/* oxlint-disable max-lines, max-lines-per-function -- Catálogo estático oficial das 71 cartas de equipamento, sobreviventes, inimigos e distribuição inicial */
import type { CharacterDefinition } from "../characters/types.ts";
import type { CreateDeckEntry, ItemDefinition, ItemInstance } from "../equipment/types.ts";
import type {
  EquipmentCatalogCard,
  ExtendedEnemyDefinition,
  SpawnScalingRule,
  StartingEquipmentCard,
  StartingEquipmentDistributionResult,
} from "./types.ts";

export const DEFAULT_ITEM_DEFINITIONS: Readonly<Record<string, ItemDefinition>> = {
  // === Armadilha de Procura (E01–E04) ===
  aaahh: {
    id: "aaahh",
    name: "Aaahh!!",
    category: "consumable",
    handsRequired: 0,
    noisy: false,
    metadata: {
      trap: true,
      spawnWalkerOnDraw: true,
      effectPt: "Coloque imediatamente 1 Lerdo na Zona do Sobrevivente e descarte esta carta.",
    },
  },

  // === Armas Corpo a Corpo (Black Plague) ===
  "short-sword": {
    id: "short-sword",
    name: "Espada Curta",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 1,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: true,
      doorOpenMode: "roll",
      doorAccuracy: 4,
      doorNoisy: true,
      starter: true,
    },
  },
  dagger: {
    id: "dagger",
    name: "Adaga",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 1,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: true,
      doorOpenMode: "roll",
      doorAccuracy: 4,
      doorNoisy: false,
      meleeBonusDice: 1,
      effectPt: "Adicione +1 dado a outra arma Corpo a Corpo equipada.",
    },
  },
  sword: {
    id: "sword",
    name: "Espada",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 2,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: true,
      doorOpenMode: "roll",
      doorAccuracy: 4,
      doorNoisy: true,
    },
  },
  "great-sword": {
    id: "great-sword",
    name: "Espada Longa",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 5,
      accuracy: 5,
      damage: 1,
      dual: false,
      opensDoor: true,
      doorOpenMode: "roll",
      doorAccuracy: 4,
      doorNoisy: true,
    },
  },
  axe: {
    id: "axe",
    name: "Machado",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 1,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: true,
      doorOpenMode: "auto",
      doorNoisy: true,
      effectPt: "Abre portas automaticamente (produz barulho).",
    },
  },
  hammer: {
    id: "hammer",
    name: "Martelo",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 1,
      accuracy: 4,
      damage: 2,
      dual: true,
      opensDoor: true,
      doorOpenMode: "auto",
      doorNoisy: true,
      starter: true,
      effectPt: "Abre portas automaticamente (produz barulho).",
    },
  },

  // === Armas à Distância (Black Plague) ===
  "short-bow": {
    id: "short-bow",
    name: "Arco Curto",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 1,
      accuracy: 3,
      damage: 1,
      dual: false,
      opensDoor: false,
      ammoType: "bow",
      starter: true,
    },
  },
  longbow: {
    id: "longbow",
    name: "Arco Longo",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 1,
      rangeMax: 3,
      dice: 1,
      accuracy: 3,
      damage: 1,
      dual: false,
      opensDoor: false,
      ammoType: "bow",
    },
  },
  crossbow: {
    id: "crossbow",
    name: "Besta",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 1,
      rangeMax: 3,
      dice: 2,
      accuracy: 4,
      damage: 2,
      dual: false,
      opensDoor: false,
      ammoType: "crossbow",
    },
  },
  "hand-crossbow": {
    id: "hand-crossbow",
    name: "Besta de Mão",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 2,
      accuracy: 3,
      damage: 1,
      dual: true,
      opensDoor: false,
      ammoType: "crossbow",
      reloadRequired: true,
    },
  },
  "repeating-crossbow": {
    id: "repeating-crossbow",
    name: "Besta de Repetição",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 3,
      accuracy: 5,
      damage: 1,
      dual: true,
      opensDoor: false,
      ammoType: "crossbow",
    },
  },
  "orcish-crossbow": {
    id: "orcish-crossbow",
    name: "Besta Orc",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 1,
      rangeMax: 2,
      dice: 2,
      accuracy: 3,
      damage: 2,
      dual: false,
      opensDoor: false,
      ammoType: "crossbow",
      reloadRequired: true,
      vault: true,
      hasMeleeProfile: true,
      meleeRangeMin: 0,
      meleeRangeMax: 0,
      meleeDice: 2,
      meleeAccuracy: 3,
      meleeDamage: 2,
      meleeNoisy: false,
      effectPt:
        "Arma de Cofre (Vault): ataque à distância recarregável (1–2, 2 dados, 3+, dano 2) e perfil secundário Corpo a Corpo (0, 2 dados, 3+, dano 2).",
    },
  },

  // === Feitiços de Combate (Black Plague) ===
  "mana-blast": {
    id: "mana-blast",
    name: "Explosão de Mana",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 1,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: false,
      starter: true,
    },
  },
  fireball: {
    id: "fireball",
    name: "Bola de Fogo",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 3,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: false,
    },
  },
  "lightning-bolt": {
    id: "lightning-bolt",
    name: "Relâmpago",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      rangeMin: 0,
      rangeMax: 3,
      dice: 1,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: false,
    },
  },
  "death-strike": {
    id: "death-strike",
    name: "Rajada Fatal",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 1,
      accuracy: 4,
      damage: 2,
      dual: true,
      opensDoor: false,
    },
  },
  inferno: {
    id: "inferno",
    name: "Inferno",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      dice: 4,
      accuracy: 4,
      damage: 2,
      dual: true,
      opensDoor: false,
      vault: true,
    },
  },

  // === Encantamentos (Black Plague) ===
  healing: {
    id: "healing",
    name: "Cura",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      heal: 1,
      enchantment: true,
      effectPt: "Uma vez por turno, o Sobrevivente alvo recupera 1 Ferimento.",
    },
  },
  invisibility: {
    id: "invisibility",
    name: "Invisibilidade",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      enchantment: true,
      effectPt: "Concede a habilidade Apodrecido até o fim da Rodada.",
    },
  },
  repulse: {
    id: "repulse",
    name: "Repulsão",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      enchantment: true,
      effectPt: "Empurra zumbis de uma Zona visível para uma Zona adjacente.",
    },
  },
  speed: {
    id: "speed",
    name: "Velocidade",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: {
      enchantment: true,
      effectPt: "Um Sobrevivente em Zona sem Zumbis realiza Movimento de até 2 Zonas.",
    },
  },

  // === Armaduras e Escudos (Black Plague) ===
  "leather-armor": {
    id: "leather-armor",
    name: "Armadura de Couro",
    category: "armor",
    handsRequired: 0,
    equippableInArmorSlot: true,
    metadata: { armorRoll: 5 },
  },
  "chainmail-armor": {
    id: "chainmail-armor",
    name: "Cota de Malha",
    category: "armor",
    handsRequired: 0,
    equippableInArmorSlot: true,
    metadata: { armorRoll: 4 },
  },
  "plate-armor": {
    id: "plate-armor",
    name: "Armadura de Placas",
    category: "armor",
    handsRequired: 0,
    equippableInArmorSlot: true,
    metadata: { armorRoll: 3 },
  },
  shield: {
    id: "shield",
    name: "Escudo",
    category: "armor",
    handsRequired: 1,
    slotRestriction: "hand",
    metadata: {
      armorRoll: 4,
      shieldReroll: true,
      effectPt: "Armadura 4+ ou rerrole rolagens de Armadura realizadas com outra armadura.",
    },
  },

  // === Itens, Provisões e Munições (Black Plague) ===
  torch: {
    id: "torch",
    name: "Tocha",
    category: "utility",
    handsRequired: 1,
    noisy: false,
    metadata: {
      illuminates: true,
      searchBonusCards: 1,
      effectPt: "Compre 2 cartas ao realizar uma Procura; acende Bile de Dragão.",
    },
  },
  "dragon-bile": {
    id: "dragon-bile",
    name: "Bile de Dragão",
    category: "consumable",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 1,
      effectPt: "Coloque uma ficha de Bile de Dragão no alcance 0–1.",
    },
  },
  apples: {
    id: "apples",
    name: "Maçãs",
    category: "consumable",
    handsRequired: 0,
    metadata: { xpBonus: 1, effectPt: "Descarte esta carta: ganhe 1 ponto de experiência." },
  },
  "salted-meat": {
    id: "salted-meat",
    name: "Carne Seca",
    category: "consumable",
    handsRequired: 0,
    metadata: { xpBonus: 1, effectPt: "Descarte esta carta: ganhe 1 ponto de experiência." },
  },
  water: {
    id: "water",
    name: "Água",
    category: "consumable",
    handsRequired: 0,
    metadata: { xpBonus: 1, effectPt: "Descarte esta carta: ganhe 1 ponto de experiência." },
  },
  "plenty-of-arrows": {
    id: "plenty-of-arrows",
    name: "Muitas Flechas",
    category: "utility",
    handsRequired: 0,
    metadata: { ammoReroll: "bow", effectPt: "Rerrole ataques com armas de FLECHAS (Arcos)." },
  },
  "plenty-of-bolts": {
    id: "plenty-of-bolts",
    name: "Muitos Virotes",
    category: "utility",
    handsRequired: 0,
    metadata: {
      ammoReroll: "crossbow",
      effectPt: "Rerrole ataques com armas de VIROTES (Bestas).",
    },
  },

  // === Aliases legados mantidos para retrocompatibilidade com testes/fixtures ===
  "battle-axe": {
    id: "battle-axe",
    name: "Machado",
    category: "weapon",
    handsRequired: 1,
    noisy: false,
    metadata: {
      rangeMin: 0,
      rangeMax: 0,
      dice: 1,
      accuracy: 4,
      damage: 1,
      dual: true,
      opensDoor: true,
      doorOpenMode: "auto",
      doorNoisy: true,
    },
  },
  buckler: {
    id: "buckler",
    name: "Escudo",
    category: "armor",
    handsRequired: 1,
    slotRestriction: "hand",
    metadata: { armorRoll: 4, shieldReroll: true },
  },
  chainmail: {
    id: "chainmail",
    name: "Cota de Malha",
    category: "armor",
    handsRequired: 0,
    equippableInArmorSlot: true,
    metadata: { armorRoll: 4 },
  },
  lantern: {
    id: "lantern",
    name: "Tocha",
    category: "utility",
    handsRequired: 1,
    noisy: false,
    metadata: { illuminates: true },
  },
  elixir: {
    id: "elixir",
    name: "Cura",
    category: "consumable",
    handsRequired: 0,
    metadata: { heal: 1 },
  },
  "fire-bolt": {
    id: "fire-bolt",
    name: "Raio de Fogo",
    category: "spell",
    handsRequired: 1,
    noisy: true,
    metadata: { rangeMin: 1, rangeMax: 2, dice: 2, accuracy: 4, damage: 1 },
  },
};

/**
 * Pool oficial das 6 cartas de Equipamento Inicial da caixa base (manual p. 6 / cartas.csv):
 * 1 Hammer (E55), 1 Mana Blast (E45), 1 Short Bow (E12) e 3 Short Swords (E41–E43).
 */
export const STARTING_EQUIPMENT_POOL: readonly StartingEquipmentCard[] = [
  { cardId: "starting:hammer#1", cardCode: "E55", definitionId: "hammer" },
  { cardId: "starting:mana-blast#1", cardCode: "E45", definitionId: "mana-blast" },
  { cardId: "starting:short-bow#1", cardCode: "E12", definitionId: "short-bow" },
  { cardId: "starting:short-sword#1", cardCode: "E41", definitionId: "short-sword" },
  { cardId: "starting:short-sword#2", cardCode: "E42", definitionId: "short-sword" },
  { cardId: "starting:short-sword#3", cardCode: "E43", definitionId: "short-sword" },
];

/**
 * Cartas exclusivas de Cofre (Vault), separadas do baralho inicial padrão (manual p. 6 / p. 37):
 * Orcish Crossbow (E24) e Inferno (E48).
 */
export const VAULT_EQUIPMENT_ENTRIES: readonly CreateDeckEntry[] = [
  { definition: DEFAULT_ITEM_DEFINITIONS["orcish-crossbow"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["inferno"], copies: 1 },
];

/**
 * Baralho oficial de busca da caixa base Zombicide: Black Plague (63 cartas:
 * 59 equipamentos/itens + 4 cópias de Aaahh!!; as 6 cartas iniciais ficam no
 * STARTING_EQUIPMENT_POOL e as 2 cartas de Vault ficam em VAULT_EQUIPMENT_ENTRIES = 71 total).
 */
export const DEFAULT_EQUIPMENT_ENTRIES: readonly CreateDeckEntry[] = [
  { definition: DEFAULT_ITEM_DEFINITIONS["aaahh"], copies: 4 },
  { definition: DEFAULT_ITEM_DEFINITIONS["dagger"], copies: 4 },
  { definition: DEFAULT_ITEM_DEFINITIONS["water"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["short-bow"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["longbow"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["leather-armor"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["plate-armor"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["crossbow"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["hand-crossbow"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["repeating-crossbow"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["dragon-bile"], copies: 4 },
  { definition: DEFAULT_ITEM_DEFINITIONS["fireball"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["salted-meat"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["chainmail-armor"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["healing"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["shield"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["sword"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["short-sword"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["mana-blast"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["great-sword"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["invisibility"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["apples"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["axe"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["hammer"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["plenty-of-arrows"], copies: 3 },
  { definition: DEFAULT_ITEM_DEFINITIONS["plenty-of-bolts"], copies: 3 },
  { definition: DEFAULT_ITEM_DEFINITIONS["death-strike"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["repulse"], copies: 1 },
  { definition: DEFAULT_ITEM_DEFINITIONS["lightning-bolt"], copies: 2 },
  { definition: DEFAULT_ITEM_DEFINITIONS["torch"], copies: 4 },
  { definition: DEFAULT_ITEM_DEFINITIONS["speed"], copies: 1 },
];

/**
 * Catálogo auditável das 71 cartas oficiais E01–E71 de `docs/cartas.csv`.
 */
export const OFFICIAL_EQUIPMENT_CARDS: readonly EquipmentCatalogCard[] = [
  {
    cardCode: "E01",
    definitionId: "aaahh",
    pool: "standard",
    namePt: "Aaahh!!",
    nameEn: "Aaahh!!",
  },
  {
    cardCode: "E02",
    definitionId: "aaahh",
    pool: "standard",
    namePt: "Aaahh!!",
    nameEn: "Aaahh!!",
  },
  {
    cardCode: "E03",
    definitionId: "aaahh",
    pool: "standard",
    namePt: "Aaahh!!",
    nameEn: "Aaahh!!",
  },
  {
    cardCode: "E04",
    definitionId: "aaahh",
    pool: "standard",
    namePt: "Aaahh!!",
    nameEn: "Aaahh!!",
  },
  { cardCode: "E05", definitionId: "dagger", pool: "standard", namePt: "Adaga", nameEn: "Dagger" },
  { cardCode: "E06", definitionId: "dagger", pool: "standard", namePt: "Adaga", nameEn: "Dagger" },
  { cardCode: "E07", definitionId: "dagger", pool: "standard", namePt: "Adaga", nameEn: "Dagger" },
  { cardCode: "E08", definitionId: "dagger", pool: "standard", namePt: "Adaga", nameEn: "Dagger" },
  { cardCode: "E09", definitionId: "water", pool: "standard", namePt: "Água", nameEn: "Water" },
  { cardCode: "E10", definitionId: "water", pool: "standard", namePt: "Água", nameEn: "Water" },
  {
    cardCode: "E11",
    definitionId: "short-bow",
    pool: "standard",
    namePt: "Arco Curto",
    nameEn: "Short Bow",
  },
  {
    cardCode: "E12",
    definitionId: "short-bow",
    pool: "starting",
    namePt: "Arco Curto inicial",
    nameEn: "Short Bow (starting equipment)",
  },
  {
    cardCode: "E13",
    definitionId: "longbow",
    pool: "standard",
    namePt: "Arco Longo",
    nameEn: "Longbow",
  },
  {
    cardCode: "E14",
    definitionId: "longbow",
    pool: "standard",
    namePt: "Arco Longo",
    nameEn: "Longbow",
  },
  {
    cardCode: "E15",
    definitionId: "leather-armor",
    pool: "standard",
    namePt: "Armadura de Couro",
    nameEn: "Leather Armor",
  },
  {
    cardCode: "E16",
    definitionId: "leather-armor",
    pool: "standard",
    namePt: "Armadura de Couro",
    nameEn: "Leather Armor",
  },
  {
    cardCode: "E17",
    definitionId: "plate-armor",
    pool: "standard",
    namePt: "Armadura de Placas",
    nameEn: "Plate Armor",
  },
  {
    cardCode: "E18",
    definitionId: "crossbow",
    pool: "standard",
    namePt: "Besta",
    nameEn: "Crossbow",
  },
  {
    cardCode: "E19",
    definitionId: "crossbow",
    pool: "standard",
    namePt: "Besta",
    nameEn: "Crossbow",
  },
  {
    cardCode: "E20",
    definitionId: "hand-crossbow",
    pool: "standard",
    namePt: "Besta de Mão",
    nameEn: "Hand Crossbow",
  },
  {
    cardCode: "E21",
    definitionId: "hand-crossbow",
    pool: "standard",
    namePt: "Besta de Mão",
    nameEn: "Hand Crossbow",
  },
  {
    cardCode: "E22",
    definitionId: "repeating-crossbow",
    pool: "standard",
    namePt: "Besta de Repetição",
    nameEn: "Repeating Crossbow",
  },
  {
    cardCode: "E23",
    definitionId: "repeating-crossbow",
    pool: "standard",
    namePt: "Besta de Repetição",
    nameEn: "Repeating Crossbow",
  },
  {
    cardCode: "E24",
    definitionId: "orcish-crossbow",
    pool: "vault",
    namePt: "Besta Orc",
    nameEn: "Orcish Crossbow",
  },
  {
    cardCode: "E25",
    definitionId: "dragon-bile",
    pool: "standard",
    namePt: "Bílis de Dragão",
    nameEn: "Dragon Bile",
  },
  {
    cardCode: "E26",
    definitionId: "dragon-bile",
    pool: "standard",
    namePt: "Bílis de Dragão",
    nameEn: "Dragon Bile",
  },
  {
    cardCode: "E27",
    definitionId: "dragon-bile",
    pool: "standard",
    namePt: "Bílis de Dragão",
    nameEn: "Dragon Bile",
  },
  {
    cardCode: "E28",
    definitionId: "dragon-bile",
    pool: "standard",
    namePt: "Bílis de Dragão",
    nameEn: "Dragon Bile",
  },
  {
    cardCode: "E29",
    definitionId: "fireball",
    pool: "standard",
    namePt: "Bola de Fogo",
    nameEn: "Fireball",
  },
  {
    cardCode: "E30",
    definitionId: "fireball",
    pool: "standard",
    namePt: "Bola de Fogo",
    nameEn: "Fireball",
  },
  {
    cardCode: "E31",
    definitionId: "salted-meat",
    pool: "standard",
    namePt: "Carne Seca",
    nameEn: "Salted Meat",
  },
  {
    cardCode: "E32",
    definitionId: "salted-meat",
    pool: "standard",
    namePt: "Carne Seca",
    nameEn: "Salted Meat",
  },
  {
    cardCode: "E33",
    definitionId: "chainmail-armor",
    pool: "standard",
    namePt: "Cota de Malha",
    nameEn: "Chainmail Armor",
  },
  {
    cardCode: "E34",
    definitionId: "chainmail-armor",
    pool: "standard",
    namePt: "Cota de Malha",
    nameEn: "Chainmail Armor",
  },
  { cardCode: "E35", definitionId: "healing", pool: "standard", namePt: "Cura", nameEn: "Healing" },
  { cardCode: "E36", definitionId: "shield", pool: "standard", namePt: "Escudo", nameEn: "Shield" },
  { cardCode: "E37", definitionId: "shield", pool: "standard", namePt: "Escudo", nameEn: "Shield" },
  { cardCode: "E38", definitionId: "sword", pool: "standard", namePt: "Espada", nameEn: "Sword" },
  { cardCode: "E39", definitionId: "sword", pool: "standard", namePt: "Espada", nameEn: "Sword" },
  {
    cardCode: "E40",
    definitionId: "short-sword",
    pool: "standard",
    namePt: "Espada Curta",
    nameEn: "Short Sword",
  },
  {
    cardCode: "E41",
    definitionId: "short-sword",
    pool: "starting",
    namePt: "Espada Curta inicial",
    nameEn: "Short Sword (starting equipment)",
  },
  {
    cardCode: "E42",
    definitionId: "short-sword",
    pool: "starting",
    namePt: "Espada Curta inicial",
    nameEn: "Short Sword (starting equipment)",
  },
  {
    cardCode: "E43",
    definitionId: "short-sword",
    pool: "starting",
    namePt: "Espada Curta inicial",
    nameEn: "Short Sword (starting equipment)",
  },
  {
    cardCode: "E44",
    definitionId: "mana-blast",
    pool: "standard",
    namePt: "Explosão de Mana",
    nameEn: "Mana Blast",
  },
  {
    cardCode: "E45",
    definitionId: "mana-blast",
    pool: "starting",
    namePt: "Explosão de Mana inicial",
    nameEn: "Mana Blast (starting equipment)",
  },
  {
    cardCode: "E46",
    definitionId: "great-sword",
    pool: "standard",
    namePt: "Espada Longa",
    nameEn: "Great Sword",
  },
  {
    cardCode: "E47",
    definitionId: "great-sword",
    pool: "standard",
    namePt: "Espada Longa",
    nameEn: "Great Sword",
  },
  { cardCode: "E48", definitionId: "inferno", pool: "vault", namePt: "Inferno", nameEn: "Inferno" },
  {
    cardCode: "E49",
    definitionId: "invisibility",
    pool: "standard",
    namePt: "Invisibilidade",
    nameEn: "Invisibility",
  },
  { cardCode: "E50", definitionId: "apples", pool: "standard", namePt: "Maçãs", nameEn: "Apples" },
  { cardCode: "E51", definitionId: "apples", pool: "standard", namePt: "Maçãs", nameEn: "Apples" },
  { cardCode: "E52", definitionId: "axe", pool: "standard", namePt: "Machado", nameEn: "Axe" },
  { cardCode: "E53", definitionId: "axe", pool: "standard", namePt: "Machado", nameEn: "Axe" },
  {
    cardCode: "E54",
    definitionId: "hammer",
    pool: "standard",
    namePt: "Martelo",
    nameEn: "Hammer",
  },
  {
    cardCode: "E55",
    definitionId: "hammer",
    pool: "starting",
    namePt: "Martelo inicial",
    nameEn: "Hammer (starting equipment)",
  },
  {
    cardCode: "E56",
    definitionId: "plenty-of-arrows",
    pool: "standard",
    namePt: "Muitas Flechas",
    nameEn: "Plenty Of Arrows",
  },
  {
    cardCode: "E57",
    definitionId: "plenty-of-arrows",
    pool: "standard",
    namePt: "Muitas Flechas",
    nameEn: "Plenty Of Arrows",
  },
  {
    cardCode: "E58",
    definitionId: "plenty-of-arrows",
    pool: "standard",
    namePt: "Muitas Flechas",
    nameEn: "Plenty Of Arrows",
  },
  {
    cardCode: "E59",
    definitionId: "plenty-of-bolts",
    pool: "standard",
    namePt: "Muitos Virotes",
    nameEn: "Plenty Of Bolts",
  },
  {
    cardCode: "E60",
    definitionId: "plenty-of-bolts",
    pool: "standard",
    namePt: "Muitos Virotes",
    nameEn: "Plenty Of Bolts",
  },
  {
    cardCode: "E61",
    definitionId: "plenty-of-bolts",
    pool: "standard",
    namePt: "Muitos Virotes",
    nameEn: "Plenty Of Bolts",
  },
  {
    cardCode: "E62",
    definitionId: "death-strike",
    pool: "standard",
    namePt: "Rajada Fatal",
    nameEn: "Death Strike",
  },
  {
    cardCode: "E63",
    definitionId: "death-strike",
    pool: "standard",
    namePt: "Rajada Fatal",
    nameEn: "Death Strike",
  },
  {
    cardCode: "E64",
    definitionId: "repulse",
    pool: "standard",
    namePt: "Repulsão",
    nameEn: "Repulse",
  },
  {
    cardCode: "E65",
    definitionId: "lightning-bolt",
    pool: "standard",
    namePt: "Relâmpago",
    nameEn: "Lightning Bolt",
  },
  {
    cardCode: "E66",
    definitionId: "lightning-bolt",
    pool: "standard",
    namePt: "Relâmpago",
    nameEn: "Lightning Bolt",
  },
  { cardCode: "E67", definitionId: "torch", pool: "standard", namePt: "Tocha", nameEn: "Torch" },
  { cardCode: "E68", definitionId: "torch", pool: "standard", namePt: "Tocha", nameEn: "Torch" },
  { cardCode: "E69", definitionId: "torch", pool: "standard", namePt: "Tocha", nameEn: "Torch" },
  { cardCode: "E70", definitionId: "torch", pool: "standard", namePt: "Tocha", nameEn: "Torch" },
  {
    cardCode: "E71",
    definitionId: "speed",
    pool: "standard",
    namePt: "Velocidade",
    nameEn: "Speed",
  },
];

/**
 * Calcula as regras de escala de Spawn e limite de fuga de Necromante para 1..9+ sobreviventes
 * conforme manual oficial p. 37 ("Playing with 7+ Survivors").
 */
export function computeSpawnScalingRule(survivorCount: number): SpawnScalingRule {
  if (!Number.isInteger(survivorCount) || survivorCount < 1) {
    throw new Error(`Quantidade de sobreviventes inválida: ${String(survivorCount)}.`);
  }
  const extraSurvivors = Math.max(0, survivorCount - 6);
  const extraPairs = Math.ceil(extraSurvivors / 2);
  return {
    survivorCount,
    additionalSpawnTokens: extraPairs,
    necromancerEscapeSpawnLimit: 6 + extraPairs,
    extraStartingEquipmentCards: extraSurvivors,
  };
}

const DEFAULT_PREFERRED_STARTER_BY_CHAR: Readonly<Record<string, string>> = {
  clovis: "short-sword",
  nelly: "short-sword",
  ann: "short-sword",
  baldric: "mana-blast",
  samson: "hammer",
  silas: "short-bow",
};

/**
 * Distribuição cooperativa das 6 cartas iniciais oficiais (manual p. 6) com suporte a 7+ sobreviventes (p. 37).
 * - Valida que cada carta do pool inicial é atribuída no máximo 1 vez.
 * - Garante que cada sobrevivente receba pelo menos 1 carta inicial.
 * - Quando `customAssignment` não é informado, aplica fallback determinístico.
 */
export function distributeStartingEquipment(
  survivorIds: readonly string[],
  customAssignment?: Readonly<Record<string, readonly string[]>>,
): StartingEquipmentDistributionResult {
  if (survivorIds.length === 0) {
    throw new Error("É necessário ao menos um sobrevivente para distribuir equipamentos iniciais.");
  }

  const seenSurvivors = new Set<string>();
  for (const id of survivorIds) {
    const trimmed = id.trim();
    if (!trimmed) {
      throw new Error("ID de sobrevivente inválido na distribuição de equipamentos iniciais.");
    }
    if (seenSurvivors.has(trimmed)) {
      throw new Error(
        `Sobrevivente duplicado na distribuição de equipamentos iniciais: "${trimmed}".`,
      );
    }
    seenSurvivors.add(trimmed);
  }

  const extraStartingCardsAdded = Math.max(0, survivorIds.length - STARTING_EQUIPMENT_POOL.length);
  const pool: StartingEquipmentCard[] = [...STARTING_EQUIPMENT_POOL];
  for (let i = 1; i <= extraStartingCardsAdded; i++) {
    pool.push({
      cardId: `starting:extra:short-sword#${i}`,
      cardCode: `EXTRA-${i}`,
      definitionId: "short-sword",
    });
  }

  const available = [...pool];
  const assignments: Record<string, ItemInstance[]> = {};
  for (const id of survivorIds) {
    assignments[id] = [];
  }

  const takeCardFromPool = (selector: string): ItemInstance => {
    const byCardIdIdx = available.findIndex((c) => c.cardId === selector);
    if (byCardIdIdx !== -1) {
      const [picked] = available.splice(byCardIdIdx, 1);
      return { instanceId: picked.cardId, definitionId: picked.definitionId };
    }
    const byDefIdIdx = available.findIndex((c) => c.definitionId === selector);
    if (byDefIdIdx !== -1) {
      const [picked] = available.splice(byDefIdIdx, 1);
      return { instanceId: picked.cardId, definitionId: picked.definitionId };
    }
    throw new Error(
      `Carta inicial "${selector}" indisponível no pool ou já atribuída a outro sobrevivente.`,
    );
  };

  if (customAssignment !== undefined) {
    for (const survivorId of Object.keys(customAssignment)) {
      if (!seenSurvivors.has(survivorId)) {
        throw new Error(
          `Sobrevivente "${survivorId}" em customAssignment não pertence à lista de sobreviventes.`,
        );
      }
    }

    for (const survivorId of survivorIds) {
      const requested = customAssignment[survivorId];
      if (requested === undefined) {
        continue;
      }
      if (requested.length === 0) {
        throw new Error(
          `Sobrevivente "${survivorId}" deve receber ao menos 1 carta de equipamento inicial.`,
        );
      }
      for (const selector of requested) {
        assignments[survivorId].push(takeCardFromPool(selector));
      }
    }

    // Qualquer sobrevivente não mencionado em customAssignment recebe 1 carta do restante do pool
    for (const survivorId of survivorIds) {
      if (assignments[survivorId].length === 0) {
        const preferred = DEFAULT_PREFERRED_STARTER_BY_CHAR[survivorId];
        const preferredIdx =
          preferred !== undefined ? available.findIndex((c) => c.definitionId === preferred) : -1;
        const idx = preferredIdx !== -1 ? preferredIdx : 0;
        if (available.length === 0) {
          throw new Error(`Não restam cartas no pool inicial para o sobrevivente "${survivorId}".`);
        }
        const [picked] = available.splice(idx, 1);
        assignments[survivorId].push({
          instanceId: picked.cardId,
          definitionId: picked.definitionId,
        });
      }
    }
  } else {
    // Fallback determinístico: respeita afinidade canônica quando disponível, sem repetir cartas
    for (const survivorId of survivorIds) {
      const preferred = DEFAULT_PREFERRED_STARTER_BY_CHAR[survivorId];
      const preferredIdx =
        preferred !== undefined ? available.findIndex((c) => c.definitionId === preferred) : -1;
      const idx = preferredIdx !== -1 ? preferredIdx : 0;
      const [picked] = available.splice(idx, 1);
      assignments[survivorId].push({
        instanceId: picked.cardId,
        definitionId: picked.definitionId,
      });
    }
  }

  return {
    assignments,
    unassignedPool: available.map((c) => ({
      instanceId: c.cardId,
      definitionId: c.definitionId,
    })),
    extraStartingCardsAdded,
  };
}

export const DEFAULT_CHARACTER_CATALOG: readonly CharacterDefinition[] = [
  {
    id: "clovis",
    name: "Clovis",
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-sword"],
    skills: [
      {
        id: "clovis-blue-melee-die",
        name: "+1 dado: Corpo a Corpo",
        description: "Adiciona +1 dado em ataques corpo a corpo.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: "clovis-yellow-action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "clovis-orange-melee",
        name: "+1 Ação Grátis: Corpo a Corpo",
        description: "Concede uma ação gratuita de combate corpo a corpo por turno.",
        trigger: "on_turn_start",
        unlockAt: "orange",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "clovis-red-combat",
        name: "+1 na Rolagem: Combate",
        description: "+1 em todas as rolagens de combate.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "accuracy_modifier", value: 1 },
      },
    ],
  },
  {
    id: "nelly",
    name: "Nelly",
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-sword"],
    skills: [
      {
        id: "nelly-blue-move",
        name: "+1 Ação Grátis: Movimento",
        description: "1 movimento gratuito por turno.",
        trigger: "before_move",
        unlockAt: "blue",
        effect: { kind: "free_move", value: 1 },
      },
      {
        id: "nelly-yellow-action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "nelly-orange-bloodlust",
        name: "Sede de Sangue: Corpo a Corpo",
        description: "Avança e golpeia em combate corpo a corpo com bônus.",
        trigger: "before_attack",
        unlockAt: "orange",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: "nelly-red-hitrun",
        name: "Bater e Correr",
        description: "1 movimento gratuito após atacar.",
        trigger: "after_attack",
        unlockAt: "red",
        effect: { kind: "free_move", value: 1 },
      },
    ],
  },
  {
    id: "baldric",
    name: "Baldric",
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["mana-blast"],
    skills: [
      {
        id: "baldric-blue-spellcaster",
        name: "Conjurador",
        description: "+1 ação gratuita de magia por turno.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: "baldric-yellow-action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "baldric-orange-magic",
        name: "+1 Ação Grátis: Magia",
        description: "Concede uma ação gratuita de magia por turno.",
        trigger: "on_turn_start",
        unlockAt: "orange",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "baldric-red-magic-die",
        name: "+1 dado: Magia",
        description: "+1 dado em ataques mágicos.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "bonus_dice", value: 1 },
      },
    ],
  },
  {
    id: "ann",
    name: "Ann",
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-sword"],
    skills: [
      {
        id: "ann-blue-bloodlust",
        name: "Sede de Sangue: Corpo a Corpo",
        description: "Avança até 2 zonas para executar um ataque corpo a corpo.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: "ann-yellow-action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "ann-orange-melee",
        name: "+1 Ação Grátis: Corpo a Corpo",
        description: "Concede uma ação gratuita de combate corpo a corpo.",
        trigger: "on_turn_start",
        unlockAt: "orange",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "ann-red-roll",
        name: "+1 na Rolagem: Combate",
        description: "+1 em todas as rolagens de combate.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "accuracy_modifier", value: 1 },
      },
    ],
  },
  {
    id: "samson",
    name: "Samson",
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["hammer"],
    skills: [
      {
        id: "samson-blue-ironhide",
        name: "Pele de Ferro",
        description: "Reduz em 1 o dano recebido em combate corpo a corpo.",
        trigger: "before_damage",
        unlockAt: "blue",
        effect: { kind: "damage_reduction", value: 1 },
      },
      {
        id: "samson-yellow-action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "samson-orange-die",
        name: "+1 dado: Combate",
        description: "+1 dado em ataques de combate.",
        trigger: "before_attack",
        unlockAt: "orange",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: "samson-red-damage",
        name: "+1 Dano: Corpo a Corpo",
        description: "Aumenta o dano dos ataques corpo a corpo.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "accuracy_modifier", value: 1 },
      },
    ],
  },
  {
    id: "silas",
    name: "Silas",
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-bow"],
    skills: [
      {
        id: "silas-blue-ranged",
        name: "+1 na Rolagem: À Distância",
        description: "+1 de precisão em ataques à distância.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "accuracy_modifier", value: 1 },
      },
      {
        id: "silas-yellow-action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "silas-orange-ranged",
        name: "+1 Ação Grátis: À Distância",
        description: "Concede uma ação gratuita de ataque à distância.",
        trigger: "on_turn_start",
        unlockAt: "orange",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: "silas-red-ironrain",
        name: "+1 dado: À Distância",
        description: "+1 dado em ataques à distância.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "bonus_dice", value: 1 },
      },
    ],
  },
];

export const DEFAULT_ENEMY_DEFINITIONS: Readonly<Record<string, ExtendedEnemyDefinition>> = {
  walker: {
    typeId: "walker",
    name: "Lerdo",
    actionsPerActivation: 1,
    damage: 1,
    armor: 1,
    maxHealth: 1,
    minDamageToKill: 1,
    ignoresArmor: false,
    rewardXp: 1,
  },
  runner: {
    typeId: "runner",
    name: "Corredor",
    actionsPerActivation: 2,
    damage: 1,
    armor: 1,
    maxHealth: 1,
    minDamageToKill: 1,
    ignoresArmor: false,
    rewardXp: 1,
  },
  fatty: {
    typeId: "fatty",
    name: "Balofo",
    actionsPerActivation: 1,
    damage: 1,
    armor: 2,
    maxHealth: 2,
    minDamageToKill: 2,
    ignoresArmor: false,
    rewardXp: 1,
  },
  abomination: {
    typeId: "abomination",
    name: "Abominação",
    actionsPerActivation: 1,
    damage: 1,
    armor: 3,
    maxHealth: 3,
    minDamageToKill: 3,
    ignoresArmor: true,
    rewardXp: 5,
  },
  necromancer: {
    typeId: "necromancer",
    name: "Necromante",
    actionsPerActivation: 1,
    damage: 1,
    armor: 1,
    maxHealth: 1,
    minDamageToKill: 1,
    ignoresArmor: false,
    rewardXp: 1,
  },
};
