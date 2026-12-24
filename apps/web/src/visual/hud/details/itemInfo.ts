import type { ItemDefinition } from "../../../../../../packages/engine/equipment/types";
import type { EquippedItemView } from "../types.ts";
import type {
  EnchantmentKind,
  ItemDetailInfo,
  ItemDetailTag,
  ItemSlotLocation,
  ItemWeaponStats,
} from "./types.ts";

export const BACKPACK_ONLY_IDS = new Set(["plenty-of-arrows", "plenty-of-bolts"]);

export const ENCHANTMENT_IDS: ReadonlySet<string> = new Set<EnchantmentKind>([
  "healing",
  "invisibility",
  "repulse",
  "speed",
]);

function isEnchantmentKind(id: string): id is EnchantmentKind {
  return id === "healing" || id === "invisibility" || id === "repulse" || id === "speed";
}

function toPrimitiveText(value: unknown, fallback?: string): string | null {
  if (typeof value === "number" || typeof value === "string") {
    return String(value);
  }
  return fallback ?? null;
}

export function formatRange(
  rangeMin: unknown,
  rangeMax: unknown,
  rangeSingle?: unknown,
): string | null {
  if (typeof rangeMin === "number" && typeof rangeMax === "number") {
    return rangeMin === rangeMax ? `${rangeMin}` : `${rangeMin}–${rangeMax}`;
  }
  return toPrimitiveText(rangeSingle);
}

export function getSlotLabelPt(slotLocation: ItemSlotLocation): string {
  switch (slotLocation) {
    case "leftHand":
      return "Mão Esquerda";
    case "rightHand":
      return "Mão Direita";
    case "armor":
      return "Armadura (Corpo)";
    case "backpack":
      return "Mochila";
    default:
      return "Mochila";
  }
}

function resolveCategoryLabel(
  item: EquippedItemView,
  meta: Readonly<Record<string, unknown>>,
  flags: {
    readonly isEnchantment: boolean;
    readonly isFood: boolean;
    readonly isBackpackPassive: boolean;
  },
): string {
  if (flags.isEnchantment) return "Encantamento";
  if (item.category === "spell") return "Feitiço de Combate";
  if (item.category === "armor") {
    return meta.shieldReroll === true ? "Escudo" : "Armadura";
  }
  if (flags.isFood) return "Provisão";
  if (flags.isBackpackPassive) return "Munição";
  if (item.category === "weapon") {
    const maxR = typeof meta.rangeMax === "number" ? meta.rangeMax : 0;
    return maxR > 0 ? "Arma à Distância" : "Arma Corpo a Corpo";
  }
  if (item.category === "consumable") return "Consumível";
  if (item.category === "utility") return "Utilitário";
  return "Equipamento";
}

function resolveSlotHint(flags: {
  readonly isBackpackPassive: boolean;
  readonly isPureArmor: boolean;
  readonly canEquipInArmor: boolean;
  readonly canEquipInHands: boolean;
  readonly isFood: boolean;
}): string {
  if (flags.isBackpackPassive) return "Ativo na Mochila";
  if (flags.isPureArmor) return "Equipa no Corpo (Armadura)";
  if (flags.canEquipInArmor && flags.canEquipInHands) return "Equipa na Mão ou Corpo";
  if (flags.isFood) return "Consumível da Mão ou Mochila";
  return "Equipa na Mão";
}

function buildItemTags(
  def: ItemDefinition | undefined,
  meta: Readonly<Record<string, unknown>>,
  weaponStats: ItemWeaponStats | null,
  flags: {
    readonly isFood: boolean;
    readonly foodXpBonus: number;
    readonly isEnchantment: boolean;
    readonly isBackpackPassive: boolean;
  },
): ItemDetailTag[] {
  const tags: ItemDetailTag[] = [];
  if (meta.dual === true) {
    tags.push({ id: "dual", label: "Empunhadura Dupla", tone: "gold" });
  }
  if (def?.noisy === true) {
    tags.push({ id: "noisy", label: "Barulhenta", tone: "crimson" });
  } else if (weaponStats) {
    tags.push({ id: "silent", label: "Silenciosa", tone: "emerald" });
  }
  if (meta.opensDoor === true) {
    if (meta.doorOpenMode === "auto") {
      tags.push({
        id: "door",
        label:
          meta.doorNoisy === false
            ? "Abre Porta (Auto · Silenciosa)"
            : "Abre Porta (Auto · Barulho)",
        tone: "gold",
      });
    } else {
      const acc = typeof meta.doorAccuracy === "number" ? meta.doorAccuracy : 4;
      tags.push({
        id: "door",
        label:
          meta.doorNoisy === false
            ? `Abre Porta (${acc}+ · Silenciosa)`
            : `Abre Porta (${acc}+ · Barulho)`,
        tone: "gold",
      });
    }
  }
  if (meta.reloadRequired === true) {
    tags.push({ id: "reload", label: "Exige Recarga", tone: "crimson" });
  }
  if (meta.ammoType === "bow") {
    tags.push({ id: "ammo", label: "Usa Flechas", tone: "neutral" });
  } else if (meta.ammoType === "crossbow") {
    tags.push({ id: "ammo", label: "Usa Virotes", tone: "neutral" });
  }
  if (meta.illuminates === true) {
    tags.push({ id: "light", label: "Iluminação", tone: "gold" });
  }
  if (typeof meta.searchBonusCards === "number" && meta.searchBonusCards > 0) {
    tags.push({ id: "search", label: `+${meta.searchBonusCards} Carta na Busca`, tone: "gold" });
  }
  if (flags.isFood) {
    tags.push({ id: "xp", label: `+${flags.foodXpBonus} XP ao Consumir`, tone: "emerald" });
  }
  if (flags.isEnchantment) {
    tags.push({ id: "enchantment", label: "1× por Turno (Mão)", tone: "arcane" });
  }
  if (flags.isBackpackPassive) {
    tags.push({ id: "backpack-passive", label: "Ativo na Mochila", tone: "emerald" });
  }
  if (meta.vault === true) {
    tags.push({ id: "vault", label: "Artefato de Cofre", tone: "arcane" });
  }
  if (meta.starter === true) {
    tags.push({ id: "starter", label: "Inicial", tone: "neutral" });
  }
  return tags;
}

function buildItemDescription(
  item: EquippedItemView,
  meta: Readonly<Record<string, unknown>>,
  armorRoll: string | null,
  weaponStats: ItemWeaponStats | null,
): string {
  if (typeof meta.effectPt === "string" && meta.effectPt.trim().length > 0) {
    return meta.effectPt.trim();
  }
  if (armorRoll !== null && armorRoll !== "") {
    return `Quando sofrer ferimentos, role 1 dado por ferimento; resultados ${armorRoll} anulam o dano.`;
  }
  if (weaponStats) {
    const parts: string[] = [];
    if (item.category === "spell") {
      parts.push(
        `Feitiço de combate com alcance ${weaponStats.range}, rola ${weaponStats.dice} dado(s) (${weaponStats.accuracy}) causando ${weaponStats.damage} de dano.`,
      );
    } else {
      const maxR = typeof meta.rangeMax === "number" ? meta.rangeMax : 0;
      parts.push(
        maxR > 0
          ? `Ataque à distância (alcance ${weaponStats.range}, exige linha de visão): rola ${weaponStats.dice} dado(s) (${weaponStats.accuracy}), dano ${weaponStats.damage}.`
          : `Ataque corpo a corpo na mesma zona: rola ${weaponStats.dice} dado(s) (${weaponStats.accuracy}), dano ${weaponStats.damage}.`,
      );
    }
    if (meta.dual === true) {
      parts.push("Pode ser combinada em par idêntico nas duas mãos para somar os dados.");
    }
    if (meta.reloadRequired === true) {
      parts.push(
        "Fica descarregada após disparar (recarregue com 1 PA ou grátis no fim da rodada).",
      );
    }
    if (meta.opensDoor === true && meta.doorOpenMode !== "auto") {
      const acc = typeof meta.doorAccuracy === "number" ? meta.doorAccuracy : 4;
      parts.push(`Também pode arrombar portas rolando ${acc}+.`);
    }
    return parts.join(" ");
  }
  if (typeof meta.heal === "number") {
    return `Recupera ${meta.heal} ferimento do sobrevivente.`;
  }
  return "Equipamento tático de sobrevivência.";
}

export interface ResolveItemDetailsOptions {
  readonly bodySlotEquipmentId?: string;
}

/**
 * Resolve metadados, atributos, tags e descrição PT-BR completa de qualquer carta de equipamento.
 */
export function resolveItemDetails(
  item: EquippedItemView,
  definitions: Readonly<Record<string, ItemDefinition>>,
  options?: ResolveItemDetailsOptions,
): ItemDetailInfo {
  const def = definitions[item.definitionId];
  const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};

  const isBackpackPassive =
    def?.slotRestriction === "backpack" ||
    meta.inBackpack === true ||
    typeof meta.ammoReroll === "string" ||
    BACKPACK_ONLY_IDS.has(item.definitionId);

  const isHandRestricted = def?.slotRestriction === "hand" || meta.shieldReroll === true;
  const isSpecialBodyItem =
    options?.bodySlotEquipmentId !== undefined &&
    options.bodySlotEquipmentId.length > 0 &&
    options.bodySlotEquipmentId === item.definitionId;

  const canEquipInArmor =
    !isBackpackPassive &&
    (isSpecialBodyItem ||
      (!isHandRestricted &&
        (def?.category === "armor" ||
          def?.equippableInArmorSlot === true ||
          def?.slotRestriction === "body")));

  // Armaduras vestíveis vão apenas no slot de Corpo/Armadura; Escudo e itens especiais de corpo vão nas Mãos ou no Corpo
  const isPureArmor = canEquipInArmor && !isSpecialBodyItem && (def?.handsRequired ?? 0) === 0;
  const canEquipInHands = !isBackpackPassive && !isPureArmor;

  const isEnchantment = meta.enchantment === true;
  const enchantmentId: EnchantmentKind | null =
    isEnchantment && isEnchantmentKind(item.definitionId) ? item.definitionId : null;

  const foodXpBonus =
    typeof def?.xpBonus === "number"
      ? def.xpBonus
      : typeof meta.xpBonus === "number"
        ? meta.xpBonus
        : 0;
  const isFood = foodXpBonus > 0;

  const armorRaw = meta.armorRoll ?? meta.armorValue ?? meta.armor ?? meta.saveThreshold;
  const armorRoll =
    typeof armorRaw === "number" || typeof armorRaw === "string" ? `${armorRaw}+` : null;

  const rangeText = formatRange(meta.rangeMin, meta.rangeMax, meta.range);
  const hasCombatProfile =
    !isEnchantment &&
    (meta.dice !== undefined || meta.accuracy !== undefined || meta.damage !== undefined);

  const weaponStats: ItemWeaponStats | null = hasCombatProfile
    ? {
        range: rangeText ?? "0",
        dice: toPrimitiveText(meta.dice, "1") ?? "1",
        accuracy: `${toPrimitiveText(meta.accuracy, "4") ?? "4"}+`,
        damage: toPrimitiveText(meta.damage, "1") ?? "1",
      }
    : null;

  const meleeProfile: ItemWeaponStats | null =
    meta.hasMeleeProfile === true
      ? {
          range: formatRange(meta.meleeRangeMin, meta.meleeRangeMax) ?? "0",
          dice: toPrimitiveText(meta.meleeDice, "1") ?? "1",
          accuracy: `${toPrimitiveText(meta.meleeAccuracy, "4") ?? "4"}+`,
          damage: toPrimitiveText(meta.meleeDamage, "1") ?? "1",
        }
      : null;

  const categoryLabel = resolveCategoryLabel(item, meta, {
    isEnchantment,
    isFood,
    isBackpackPassive,
  });

  const slotHint = resolveSlotHint({
    isBackpackPassive,
    isPureArmor,
    canEquipInArmor,
    canEquipInHands,
    isFood,
  });

  const tags = buildItemTags(def, meta, weaponStats, {
    isFood,
    foodXpBonus,
    isEnchantment,
    isBackpackPassive,
  });

  const description = buildItemDescription(item, meta, armorRoll, weaponStats);

  return {
    definitionId: item.definitionId,
    name: def?.name ?? item.name,
    categoryLabel,
    slotHint,
    weaponStats,
    meleeProfile,
    armorRoll,
    tags,
    description,
    isFood,
    foodXpBonus,
    isEnchantment,
    enchantmentId,
    canEquipInHands,
    canEquipInArmor,
    isBackpackPassive,
  };
}

/**
 * Formata um resumo textual legível para atributos `title` nativos (ex.: Ficha do Personagem).
 */
export function formatItemSummaryText(
  item: EquippedItemView,
  definitions: Readonly<Record<string, ItemDefinition>>,
): string {
  const details = resolveItemDetails(item, definitions);
  const statPart = details.weaponStats
    ? `Alc ${details.weaponStats.range} · ${details.weaponStats.dice}D · ${details.weaponStats.accuracy} · Dano ${details.weaponStats.damage}`
    : details.armorRoll !== null && details.armorRoll !== ""
      ? `Armadura ${details.armorRoll}`
      : details.categoryLabel;
  return `${details.name} (${statPart}) — ${details.description}`;
}
