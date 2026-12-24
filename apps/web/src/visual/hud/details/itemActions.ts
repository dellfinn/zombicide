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
  details: ItemDetailInfo,
  slotLocation: Exclude<ItemSlotLocation, "backpack">,
  definitions: Readonly<Record<string, ItemDefinition>>,
  ctx: ActionContext,
): { readonly actions: InventoryActionOption[]; readonly note: string | null } {
  const { sheet, isFreeReorganize, reorgCost, hasReorgAp, reorgDisabledReason } = ctx;
  const actions: InventoryActionOption[] = [];
  const costLabel = isFreeReorganize ? "Grátis" : "1 PA";
  const hasBackpackSpace = sheet.backpack.length < sheet.backpackCapacity;
  const bodyOpts =
    sheet.bodySlotEquipmentId !== undefined
      ? { bodySlotEquipmentId: sheet.bodySlotEquipmentId }
      : undefined;

  if (slotLocation !== "armor" && details.canEquipInArmor && !sheet.armor) {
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
  }

  if (
    slotLocation === "armor" &&
    details.canEquipInHands &&
    sheet.hands.length < sheet.handCapacity
  ) {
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
    const bpDetails = resolveItemDetails(bpItem, definitions, bodyOpts);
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
  const canHealAnyTarget = options.canCastHealing ?? ctx.sheet.health < ctx.sheet.maxHealth;
  const isHealingUnavailable = details.enchantmentId === "healing" && !canHealAnyTarget;
  const isRepulse = details.enchantmentId === "repulse";

  let castDisabledReason: string | null = null;
  if (!ctx.canActTurn) {
    castDisabledReason = ctx.notTurnReason;
  } else if (alreadyCast) {
    castDisabledReason = "Esta cópia já foi conjurada neste turno.";
  } else if (!ctx.hasActionAp) {
    castDisabledReason = ctx.noApReason;
  } else if (isHealingUnavailable) {
    castDisabledReason =
      options.canCastHealing === false
        ? "Nenhum sobrevivente ferido em alcance 0–1 com linha de visão."
        : `${ctx.sheet.name} já está com vida máxima.`;
  } else if (isRepulse && options.canCastRepulse === false) {
    castDisabledReason = "Nenhuma zona com zumbis em alcance 0–1 com linha de visão e saída livre.";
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

function buildReloadWeaponAction(
  item: EquippedItemView,
  definitions: Readonly<Record<string, ItemDefinition>>,
  options: ComputeItemActionsOptions,
  ctx: ActionContext,
): InventoryActionOption | null {
  const isUnloaded = Boolean(options.unloadedWeaponIds?.includes(item.instanceId));
  if (!isUnloaded) return null;

  const isFree = Boolean(options.hasFreeReload);
  const apCost = isFree ? 0 : 1;
  const hasAp = ctx.canActTurn && (isFree || ctx.sheet.actionsRemaining >= 1);
  const def = definitions[item.definitionId];
  const isDual = def?.metadata?.dual === true;
  const hasUnloadedPartner =
    isDual &&
    ctx.sheet.hands.some(
      (h) =>
        h.instanceId !== item.instanceId &&
        h.definitionId === item.definitionId &&
        Boolean(options.unloadedWeaponIds?.includes(h.instanceId)),
    );

  return {
    id: `reload-${item.instanceId}`,
    kind: "reload_weapon",
    label: hasUnloadedPartner ? "Recarregar Par Dual" : "Recarregar Arma",
    sublabel: isFree
      ? "Grátis (Recarga Livre)"
      : hasUnloadedPartner
        ? "1 PA · Recarrega ambas"
        : "1 PA",
    apCost,
    enabled: hasAp,
    disabledReason: !ctx.canActTurn ? ctx.notTurnReason : !hasAp ? ctx.noApReason : null,
    tone: "primary",
  };
}

function buildDragonBileAction(
  item: EquippedItemView,
  options: ComputeItemActionsOptions,
  ctx: ActionContext,
): InventoryActionOption | null {
  if (item.definitionId !== "dragon-bile") return null;
  const canThrow = options.canThrowDragonBile !== false;
  const disabledReason = !ctx.canActTurn
    ? ctx.notTurnReason
    : !ctx.hasActionAp
      ? ctx.noApReason
      : !canThrow
        ? "Nenhuma zona válida em alcance 0–1 com linha de visão."
        : null;
  return {
    id: `throw-bile-${item.instanceId}`,
    kind: "throw_dragon_bile",
    label: "Lançar Bile de Dragão",
    sublabel: "1 PA · Silenciosa · Alc 0–1",
    apCost: 1,
    enabled: disabledReason === null,
    disabledReason,
    tone: "emerald",
  };
}

function buildDragonFireAction(
  item: EquippedItemView,
  options: ComputeItemActionsOptions,
  ctx: ActionContext,
): InventoryActionOption | null {
  if (item.definitionId !== "torch") return null;
  const canIgnite = Boolean(options.canIgniteDragonFire);
  const disabledReason = !ctx.canActTurn
    ? ctx.notTurnReason
    : !ctx.hasActionAp
      ? ctx.noApReason
      : !canIgnite
        ? "Nenhuma poça de Bile de Dragão em alcance 0–1 com linha de visão."
        : null;
  return {
    id: `ignite-dragon-fire-${item.instanceId}`,
    kind: "ignite_dragon_fire",
    label: "Acender Fogo de Dragão",
    sublabel: "1 PA · Incinera a zona (Alc 0–1)",
    apCost: 1,
    enabled: disabledReason === null,
    disabledReason,
    tone: "danger",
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
 * trocar atômico mão ↔ mochila mesmo com inventário cheio, recarregar, Bile/Fogo de Dragão,
 * consumir comida, conjurar encantamento e descartar).
 */
export function computeItemActions(
  item: EquippedItemView,
  slotLocation: ItemSlotLocation,
  sheet: CharacterSheetViewModel,
  definitions: Readonly<Record<string, ItemDefinition>>,
  options: ComputeItemActionsOptions = {},
): ItemActionModel {
  const bodyOpts =
    sheet.bodySlotEquipmentId !== undefined
      ? { bodySlotEquipmentId: sheet.bodySlotEquipmentId }
      : undefined;
  const baseDetails = resolveItemDetails(item, definitions, bodyOpts);
  const isUnloaded = Boolean(options.unloadedWeaponIds?.includes(item.instanceId));
  const details: ItemDetailInfo = isUnloaded
    ? {
        ...baseDetails,
        tags: [{ id: "unloaded", label: "Descarregada", tone: "crimson" }, ...baseDetails.tags],
      }
    : baseDetails;
  const ctx = buildActionContext(sheet, options);

  const slotResult =
    slotLocation === "backpack"
      ? buildBackpackSlotActions(details, ctx)
      : buildEquippedSlotActions(details, slotLocation, definitions, ctx);

  const actions: InventoryActionOption[] = [];

  if (slotLocation === "leftHand" || slotLocation === "rightHand") {
    const reloadAction = buildReloadWeaponAction(item, definitions, options, ctx);
    if (reloadAction) {
      actions.push(reloadAction);
    }
    const bileAction = buildDragonBileAction(item, options, ctx);
    if (bileAction) {
      actions.push(bileAction);
    }
    const fireAction = buildDragonFireAction(item, options, ctx);
    if (fireAction) {
      actions.push(fireAction);
    }
  }

  actions.push(...slotResult.actions);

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
