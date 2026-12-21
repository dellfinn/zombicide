import type { InventoryActionOption, ItemSlotLocation } from "../itemDetails";
import type {
  EquippedItemView,
  FormattedEquipmentSlot,
  HudActionButtonView,
  HudActionKind,
  HudInventoryAction,
} from "../types";

export interface EquipmentDefinitionLike {
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export type EquipmentDefinitionCatalog = Readonly<Record<string, EquipmentDefinitionLike>>;

export interface WeaponStatChips {
  readonly kind: "weapon";
  readonly range: string;
  readonly dice: string;
  readonly accuracy: string;
  readonly damage: string;
}

export interface ArmorStatChip {
  readonly kind: "armor";
  readonly text: string;
}

export interface FallbackStatChip {
  readonly kind: "fallback";
  readonly text: string;
}

export type EquipmentStatDisplay = WeaponStatChips | ArmorStatChip | FallbackStatChip;

export interface HoveredItemEntry {
  readonly item: EquippedItemView;
  readonly slotLocation: ItemSlotLocation;
}

export interface InspectedItemRef {
  readonly instanceId: string;
  readonly slotLocation: ItemSlotLocation;
}

export interface InspectedItemEntry {
  readonly item: EquippedItemView;
  readonly slotLocation: ItemSlotLocation;
}

export type TacticalActionId =
  | "move"
  | "attack"
  | "search"
  | "open_door"
  | "trade"
  | "make_noise"
  | "interact";

export interface TacticalActionSlotDescriptor {
  readonly id: TacticalActionId;
  readonly label: string;
  readonly shortcut: string;
  readonly btn: HudActionButtonView | undefined;
  readonly highlight: boolean;
}

function toPrimitiveText(value: unknown): string | null {
  if (typeof value === "number" || typeof value === "string") {
    return String(value);
  }
  return null;
}

export function resolveEquipmentStats(
  item: EquippedItemView,
  definitions: EquipmentDefinitionCatalog,
): EquipmentStatDisplay {
  const def = definitions[item.definitionId];
  const meta = def?.metadata;

  if (meta) {
    const armor = meta.armorRoll ?? meta.armorValue ?? meta.armor ?? meta.saveThreshold;
    if (typeof armor === "number" || typeof armor === "string") {
      return { kind: "armor", text: `${armor}+ ARMADURA` };
    }

    const rangeMin = meta.rangeMin;
    const rangeMax = meta.rangeMax;
    const rangeSingle = toPrimitiveText(meta.range);
    let rangeText: string | null = null;
    if (typeof rangeMin === "number" && typeof rangeMax === "number") {
      rangeText = rangeMin === rangeMax ? `${rangeMin}` : `${rangeMin}-${rangeMax}`;
    } else if (rangeSingle !== null) {
      rangeText = rangeSingle;
    }

    const dice = toPrimitiveText(meta.dice);
    const accuracy = toPrimitiveText(meta.accuracy);
    const damage = toPrimitiveText(meta.damage);

    if (rangeText !== null || dice !== null || accuracy !== null || damage !== null) {
      return {
        kind: "weapon",
        range: rangeText ?? "0",
        dice: dice ?? "1",
        accuracy: accuracy !== null ? `${accuracy}+` : "4+",
        damage: damage ?? "1",
      };
    }

    if (meta.illuminates === true) {
      return { kind: "fallback", text: "ILUMINAÇÃO" };
    }
    if (typeof meta.heal === "number") {
      return { kind: "fallback", text: `+${meta.heal} VIDA` };
    }
  }

  return { kind: "fallback", text: item.category.toUpperCase() };
}

export function formatStatsTooltip(
  item: EquippedItemView,
  definitions: EquipmentDefinitionCatalog,
): string {
  const stats = resolveEquipmentStats(item, definitions);
  if (stats.kind === "armor") return stats.text;
  if (stats.kind === "weapon") {
    return `Alc ${stats.range} · ${stats.dice}D · ${stats.accuracy} · Dano ${stats.damage}`;
  }
  return stats.text;
}

/**
 * Mapeia o XP para a posição visual exata sobre os 4 segmentos da trilha
 * (AZUL 0–6: 0–21%, AMARELO 7–18: 21–45%, LARANJA 19–42: 45–80%, VERMELHO 43+: 80–100%).
 */
export function computeSegmentedXpPercent(xp: number): number {
  const safeXp = Math.max(0, xp);
  if (safeXp <= 6) {
    return 8 + (safeXp / 6) * 11;
  }
  if (safeXp <= 18) {
    return 22.5 + ((safeXp - 7) / 11) * 21;
  }
  if (safeXp <= 42) {
    return 46.5 + ((safeXp - 19) / 23) * 31.5;
  }
  return Math.min(95, 82 + Math.min(safeXp - 43, 20) * 0.65);
}

export function getSlotShortLabel(slotLocation: ItemSlotLocation): string {
  switch (slotLocation) {
    case "leftHand":
      return "Mão Esquerda";
    case "rightHand":
      return "Mão Direita";
    case "armor":
      return "Armadura";
    case "backpack":
      return "Mochila";
    default:
      return "Mochila";
  }
}

export function resolveInspectedEntry(
  inspectedItem: InspectedItemRef | null,
  leftHand: EquippedItemView | null,
  rightHand: EquippedItemView | null,
  bodyArmor: EquippedItemView | null,
  backpackSlots: readonly FormattedEquipmentSlot[],
): InspectedItemEntry | null {
  if (!inspectedItem) return null;
  if (
    inspectedItem.slotLocation === "leftHand" &&
    leftHand?.instanceId === inspectedItem.instanceId
  ) {
    return { item: leftHand, slotLocation: "leftHand" };
  }
  if (
    inspectedItem.slotLocation === "rightHand" &&
    rightHand?.instanceId === inspectedItem.instanceId
  ) {
    return { item: rightHand, slotLocation: "rightHand" };
  }
  if (
    inspectedItem.slotLocation === "armor" &&
    bodyArmor?.instanceId === inspectedItem.instanceId
  ) {
    return { item: bodyArmor, slotLocation: "armor" };
  }
  if (inspectedItem.slotLocation === "backpack") {
    const found = backpackSlots.find((s) => s.item?.instanceId === inspectedItem.instanceId)?.item;
    if (found) return { item: found, slotLocation: "backpack" };
  }
  return null;
}

export function buildInventoryActionPayload(
  characterId: string,
  itemId: string,
  option: InventoryActionOption,
): HudInventoryAction {
  switch (option.kind) {
    case "equip":
      return {
        type: "equip",
        characterId,
        instanceId: itemId,
        targetSlot: option.targetSlot,
      };
    case "unequip":
      return {
        type: "unequip",
        characterId,
        instanceId: itemId,
      };
    case "swap":
      return {
        type: "swap",
        characterId,
        instanceIdA: itemId,
        instanceIdB: option.swapWithInstanceId,
      };
    case "discard":
      return {
        type: "discard",
        characterId,
        instanceId: itemId,
      };
    case "consume_food":
      return {
        type: "consume_food",
        characterId,
        instanceId: itemId,
      };
    case "cast_enchantment":
      return {
        type: "cast_enchantment",
        characterId,
        enchantmentId: option.enchantmentId,
        copyInstanceId: itemId,
      };
    case "reload_weapon":
      return {
        type: "reload_weapon",
        characterId,
        weaponInstanceId: itemId,
      };
    case "throw_dragon_bile":
      return {
        type: "throw_dragon_bile",
        characterId,
        instanceId: itemId,
      };
    case "ignite_dragon_fire":
      return {
        type: "ignite_dragon_fire",
        characterId,
        instanceId: itemId,
      };
    default: {
      const exhaustive: never = option;
      return exhaustive;
    }
  }
}

export function buildTacticalActionSlots(
  byKind: ReadonlyMap<HudActionKind, HudActionButtonView>,
  pendingAction: HudActionKind | null,
): readonly TacticalActionSlotDescriptor[] {
  const isBusy = (kind: HudActionKind) => pendingAction === kind;
  const moveBtn = byKind.get("move");
  const attackBtn = byKind.get("attack");
  const searchBtn = byKind.get("search");
  const doorBtn = byKind.get("open_door");
  const tradeBtn = byKind.get("trade");
  const noiseBtn = byKind.get("make_noise");
  const interactBtn = byKind.get("interact");

  return [
    {
      id: "move",
      label: isBusy("move") ? "..." : "MOVER",
      shortcut: "M",
      btn: moveBtn,
      highlight: false,
    },
    {
      id: "attack",
      label: isBusy("attack") ? "..." : "ATACAR",
      shortcut: "A",
      btn: attackBtn,
      highlight: true,
    },
    {
      id: "search",
      label: isBusy("search") ? "..." : "BUSCAR",
      shortcut: "B",
      btn: searchBtn,
      highlight: false,
    },
    {
      id: "open_door",
      label: isBusy("open_door") ? "..." : "PORTA",
      shortcut: "P",
      btn: doorBtn,
      highlight: false,
    },
    {
      id: "trade",
      label: isBusy("trade") ? "..." : "TROCAR",
      shortcut: "T",
      btn: tradeBtn,
      highlight: false,
    },
    {
      id: "make_noise",
      label: isBusy("make_noise") ? "..." : "BARULHO",
      shortcut: "N",
      btn: noiseBtn,
      highlight: false,
    },
    {
      id: "interact",
      label: isBusy("interact") ? "..." : (interactBtn?.shortLabel ?? "Farol").toUpperCase(),
      shortcut: "F",
      btn: interactBtn,
      highlight: Boolean(interactBtn?.enabled),
    },
  ];
}

export function resolveSkillShortcut(index: number): string {
  return index === 0 ? "H" : String(index + 1);
}

export function formatSkillCostLabel(apCost: number): string {
  return apCost > 0 ? `${apCost} PA` : "Grátis";
}
