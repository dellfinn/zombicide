import type { ItemDefinition } from "../../../../../../packages/engine/equipment/types";
import type { CharacterSheetViewModel, EquippedItemView } from "../types.ts";
import { getSlotLabelPt, resolveItemDetails } from "./itemInfo.ts";
import type {
  ComputeItemActionsOptions,
  InventoryActionOption,
  ItemActionModel,
  ItemDetailInfo,
  ItemSlotLocation,
} from "./types.ts";

interface ActionContext {
  readonly sheet: CharacterSheetViewModel;
  readonly isFreeReorganize: boolean;
  readonly reorgCost: number;
  readonly canActTurn: boolean;
  readonly hasReorgAp: boolean;
  readonly hasActionAp: boolean;
  readonly reorgDisabledReason: string | null;
  readonly actionDisabledReason: string | null;
  readonly notTurnReason: string;
  readonly noApReason: string;
}

function buildActionContext(
  sheet: CharacterSheetViewModel,
  options: ComputeItemActionsOptions,
): ActionContext {
  const isFreeReorganize = Boolean(options.freeReorganizeAllowed);
  const reorgCost = isFreeReorganize ? 0 : 1;
  const canActTurn = sheet.isActiveTurn;
  const hasReorgAp = canActTurn && (isFreeReorganize || sheet.actionsRemaining >= 1);
  const hasActionAp = canActTurn && sheet.actionsRemaining >= 1;
  const notTurnReason = "Aguarde o turno deste sobrevivente.";
  const noApReason = "Sem ações (PA) restantes neste turno.";

  return {
    sheet,
    isFreeReorganize,
    reorgCost,
    canActTurn,
    hasReorgAp,
    hasActionAp,
    reorgDisabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
    actionDisabledReason: !canActTurn ? notTurnReason : !hasActionAp ? noApReason : null,
    notTurnReason,
    noApReason,
  };
}

function buildBackpackSlotActions(
  details: ItemDetailInfo,
  ctx: ActionContext,
): { readonly actions: InventoryActionOption[]; readonly note: string | null } {
  const { sheet, isFreeReorganize, reorgCost, hasReorgAp, reorgDisabledReason } = ctx;
  const actions: InventoryActionOption[] = [];
  let note: string | null = null;
  const costLabel = isFreeReorganize ? "Grátis" : "1 PA";

  if (details.canEquipInArmor) {
    if (!sheet.armor) {
      actions.push({
        id: "equip-armor",
        kind: "equip",
        label: "Equipar no Corpo",
        sublabel: costLabel,
        apCost: reorgCost,
        targetSlot: "armor",
        enabled: hasReorgAp,
        disabledReason: reorgDisabledReason,
        tone: "primary",
      });
    } else {
      actions.push({
        id: `swap-armor-${sheet.armor.instanceId}`,
        kind: "swap",
        label: "Trocar com Armadura",
        sublabel: `${sheet.armor.name} · ${costLabel}`,
        apCost: reorgCost,
        swapWithInstanceId: sheet.armor.instanceId,
        swapWithName: sheet.armor.name,
        enabled: hasReorgAp,
        disabledReason: reorgDisabledReason,
        tone: "primary",
      });
    }
  }

  if (details.canEquipInHands) {
    if (sheet.hands.length < sheet.handCapacity) {
      actions.push({
        id: "equip-hands",
        kind: "equip",
        label: "Equipar na Mão",
        sublabel: costLabel,
        apCost: reorgCost,
        targetSlot: "hands",
        enabled: hasReorgAp,
        disabledReason: reorgDisabledReason,
        tone: "primary",
      });
    }

    sheet.hands.forEach((handItem, idx) => {
      const handLabel = idx === 0 ? "Mão Esq." : "Mão Dir.";
      actions.push({
        id: `swap-hand-${handItem.instanceId}`,
        kind: "swap",
        label: `Trocar com ${handLabel}`,
        sublabel: `${handItem.name} · ${costLabel}`,
        apCost: reorgCost,
        swapWithInstanceId: handItem.instanceId,
        swapWithName: handItem.name,
        enabled: hasReorgAp,
        disabledReason: reorgDisabledReason,
        tone: sheet.hands.length >= sheet.handCapacity ? "primary" : "neutral",
      });
    });
  } else if (details.isBackpackPassive) {
    note = "Este item fica ativo automaticamente enquanto estiver na Mochila.";
  }

  if (details.isEnchantment) {
    note = "Equipe este encantamento em uma das mãos para poder conjurá-lo.";
  }

  return { actions, note };
}

function buildEquippedSlotActions(
  slotLocation: Exclude<ItemSlotLocation, "backpack">,
  definitions: Readonly<Record<string, ItemDefinition>>,
  ctx: ActionContext,
): { readonly actions: InventoryActionOption[]; readonly note: string | null } {
  const { sheet, isFreeReorganize, reorgCost, hasReorgAp, reorgDisabledReason } = ctx;
  const actions: InventoryActionOption[] = [];
  const costLabel = isFreeReorganize ? "Grátis" : "1 PA";
  const hasBackpackSpace = sheet.backpack.length < sheet.backpackCapacity;

  if (hasBackpackSpace) {
    actions.push({
      id: "unequip",
      kind: "unequip",
      label: "Guardar na Mochila",
      sublabel: costLabel,
      apCost: reorgCost,
      enabled: hasReorgAp,
      disabledReason: reorgDisabledReason,
      tone: "neutral",
    });
  }

  const compatibleBackpackItems = sheet.backpack.filter((bpItem) => {
    const bpDetails = resolveItemDetails(bpItem, definitions);
    return slotLocation === "armor" ? bpDetails.canEquipInArmor : bpDetails.canEquipInHands;
  });

  for (const bpItem of compatibleBackpackItems) {
    actions.push({
      id: `swap-bp-${bpItem.instanceId}`,
      kind: "swap",
      label: `Trocar por ${bpItem.name}`,
      sublabel: `Mochila · ${costLabel}`,
      apCost: reorgCost,
      swapWithInstanceId: bpItem.instanceId,
      swapWithName: bpItem.name,
      enabled: hasReorgAp,
      disabledReason: reorgDisabledReason,
      tone: !hasBackpackSpace ? "primary" : "neutral",
    });
  }

  const note =
    !hasBackpackSpace && compatibleBackpackItems.length === 0
      ? "Mochila cheia e nenhum item compatível na mochila para trocar. Você pode descartar um item (0 PA)."
      : null;

  return { actions, note };
}

function buildCastEnchantmentAction(
  item: EquippedItemView,
  details: ItemDetailInfo,
  options: ComputeItemActionsOptions,
  ctx: ActionContext,
): InventoryActionOption | null {
  if (!details.isEnchantment || !details.enchantmentId) return null;

  const alreadyCast = Boolean(options.castEnchantmentCopyIdsThisTurn?.includes(item.instanceId));
  const isHealingFullHp =
    details.enchantmentId === "healing" && ctx.sheet.health >= ctx.sheet.maxHealth;
  const isRepulse = details.enchantmentId === "repulse";

  let castDisabledReason: string | null = null;
  if (!ctx.canActTurn) {
    castDisabledReason = ctx.notTurnReason;
  } else if (alreadyCast) {
    castDisabledReason = "Esta cópia já foi conjurada neste turno.";
  } else if (!ctx.hasActionAp) {
    castDisabledReason = ctx.noApReason;
  } else if (isHealingFullHp) {
    castDisabledReason = `${ctx.sheet.name} já está com vida máxima.`;
  } else if (isRepulse) {
    castDisabledReason = "Repulsão exige selecionar uma zona alvo com zumbis.";
  }

  const castLabel =
    details.enchantmentId === "invisibility"
      ? "Conjurar Invisibilidade"
      : details.enchantmentId === "speed"
        ? "Conjurar Velocidade (+2 Mov.)"
        : details.enchantmentId === "healing"
          ? "Conjurar Cura (+1 Vida)"
          : "Conjurar Repulsão";

  return {
    id: `cast-${details.enchantmentId}`,
    kind: "cast_enchantment",
    label: castLabel,
    sublabel: "1 PA · Barulhenta",
    apCost: 1,
    enchantmentId: details.enchantmentId,
    enabled: castDisabledReason === null,
    disabledReason: castDisabledReason,
    tone: "arcane",
  };
}

function buildDiscardAction(details: ItemDetailInfo, ctx: ActionContext): InventoryActionOption {
  const hasFoodBonus = details.isFood && details.foodXpBonus > 0;
  return {
    id: "discard",
    kind: "discard",
    label: hasFoodBonus ? `Descartar Item (+${details.foodXpBonus} XP)` : "Descartar Item",
    sublabel: hasFoodBonus ? `0 PA · Grátis · +${details.foodXpBonus} XP` : "0 PA · Grátis",
    apCost: 0,
    ...(hasFoodBonus ? { xpBonus: details.foodXpBonus } : {}),
    enabled: ctx.canActTurn,
    disabledReason: !ctx.canActTurn ? ctx.notTurnReason : null,
    tone: "danger",
  };
}

/**
 * Calcula todas as ações válidas de inventário para um item selecionado (equipar, guardar,
 * trocar atômico mão ↔ mochila mesmo com inventário cheio, consumir comida, conjurar encantamento e descartar).
 */
export function computeItemActions(
  item: EquippedItemView,
  slotLocation: ItemSlotLocation,
  sheet: CharacterSheetViewModel,
  definitions: Readonly<Record<string, ItemDefinition>>,
  options: ComputeItemActionsOptions = {},
): ItemActionModel {
  const details = resolveItemDetails(item, definitions);
  const ctx = buildActionContext(sheet, options);

  const slotResult =
    slotLocation === "backpack"
      ? buildBackpackSlotActions(details, ctx)
      : buildEquippedSlotActions(slotLocation, definitions, ctx);

  const actions: InventoryActionOption[] = [...slotResult.actions];

  if (details.isFood) {
    actions.push({
      id: "consume-food",
      kind: "consume_food",
      label: `Consumir (+${details.foodXpBonus} XP)`,
      sublabel: "1 PA · Descarta a carta",
      apCost: 1,
      xpBonus: details.foodXpBonus,
      enabled: ctx.hasActionAp,
      disabledReason: ctx.actionDisabledReason,
      tone: "emerald",
    });
  }

  if (slotLocation === "leftHand" || slotLocation === "rightHand") {
    const castAction = buildCastEnchantmentAction(item, details, options, ctx);
    if (castAction) {
      actions.push(castAction);
    }
  }

  actions.push(buildDiscardAction(details, ctx));

  return {
    details,
    slotLabel: getSlotLabelPt(slotLocation),
    isFreeReorganize: ctx.isFreeReorganize,
    actions,
    note: slotResult.note,
  };
}
