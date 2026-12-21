import type { ItemDefinition } from "../../../../../packages/engine/equipment/types";
import type { CharacterSheetViewModel, EquippedItemView, HudInventoryAction } from "./types";

export type ItemSlotLocation = "leftHand" | "rightHand" | "armor" | "backpack";

export type EnchantmentKind = "healing" | "invisibility" | "repulse" | "speed";

export interface ItemWeaponStats {
  readonly range: string;
  readonly dice: string;
  readonly accuracy: string;
  readonly damage: string;
}

export interface ItemDetailTag {
  readonly id: string;
  readonly label: string;
  readonly tone: "gold" | "crimson" | "arcane" | "emerald" | "neutral";
}

export interface ItemDetailInfo {
  readonly definitionId: string;
  readonly name: string;
  readonly categoryLabel: string;
  readonly slotHint: string;
  readonly weaponStats: ItemWeaponStats | null;
  readonly meleeProfile: ItemWeaponStats | null;
  readonly armorRoll: string | null;
  readonly tags: readonly ItemDetailTag[];
  readonly description: string;
  readonly isFood: boolean;
  readonly foodXpBonus: number;
  readonly isEnchantment: boolean;
  readonly enchantmentId: EnchantmentKind | null;
  readonly canEquipInHands: boolean;
  readonly canEquipInArmor: boolean;
  readonly isBackpackPassive: boolean;
}

export type InventoryActionOption =
  | {
      readonly id: string;
      readonly kind: "equip";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly targetSlot: "hands" | "armor";
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "unequip";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "swap";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly swapWithInstanceId: string;
      readonly swapWithName: string;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "consume_food";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly xpBonus: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "cast_enchantment";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enchantmentId: EnchantmentKind;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "discard";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: 0;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "danger";
    };

export interface ComputeItemActionsOptions {
  readonly freeReorganizeAllowed?: boolean;
  readonly castEnchantmentCopyIdsThisTurn?: readonly string[];
}

export interface ItemActionModel {
  readonly details: ItemDetailInfo;
  readonly slotLabel: string;
  readonly isFreeReorganize: boolean;
  readonly actions: readonly InventoryActionOption[];
  readonly note: string | null;
}

const BACKPACK_ONLY_IDS = new Set(["plenty-of-arrows", "plenty-of-bolts"]);

function isEnchantmentKind(id: string): id is EnchantmentKind {
  return id === "healing" || id === "invisibility" || id === "repulse" || id === "speed";
}

function toPrimitiveText(value: unknown, fallback?: string): string | null {
  if (typeof value === "number" || typeof value === "string") {
    return String(value);
  }
  return fallback ?? null;
}

function formatRange(rangeMin: unknown, rangeMax: unknown, rangeSingle?: unknown): string | null {
  if (typeof rangeMin === "number" && typeof rangeMax === "number") {
    return rangeMin === rangeMax ? `${rangeMin}` : `${rangeMin}–${rangeMax}`;
  }
  return toPrimitiveText(rangeSingle);
}

function getSlotLabelPt(slotLocation: ItemSlotLocation): string {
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

/**
 * Resolve metadados, atributos, tags e descrição PT-BR completa de qualquer carta de equipamento.
 */
export function resolveItemDetails(
  item: EquippedItemView,
  definitions: Readonly<Record<string, ItemDefinition>>,
): ItemDetailInfo {
  const def = definitions[item.definitionId];
  const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};

  const isBackpackPassive =
    def?.slotRestriction === "backpack" ||
    meta.inBackpack === true ||
    typeof meta.ammoReroll === "string" ||
    BACKPACK_ONLY_IDS.has(item.definitionId);

  const canEquipInArmor =
    !isBackpackPassive &&
    (def?.category === "armor" ||
      def?.equippableInArmorSlot === true ||
      def?.slotRestriction === "body");

  // Armaduras puras (handsRequired === 0) vão apenas no slot de Armadura; Escudo tem handsRequired === 1 e pode ir em Mão ou Armadura
  const isPureArmor = canEquipInArmor && (def?.handsRequired ?? 0) === 0;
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

  const weaponDice = toPrimitiveText(meta.dice, "1") ?? "1";
  const weaponAcc = toPrimitiveText(meta.accuracy, "4") ?? "4";
  const weaponDamage = toPrimitiveText(meta.damage, "1") ?? "1";

  const weaponStats: ItemWeaponStats | null = hasCombatProfile
    ? {
        range: rangeText ?? "0",
        dice: weaponDice,
        accuracy: `${weaponAcc}+`,
        damage: weaponDamage,
      }
    : null;

  const meleeDice = toPrimitiveText(meta.meleeDice, "1") ?? "1";
  const meleeAcc = toPrimitiveText(meta.meleeAccuracy, "4") ?? "4";
  const meleeDamage = toPrimitiveText(meta.meleeDamage, "1") ?? "1";

  const meleeProfile: ItemWeaponStats | null =
    meta.hasMeleeProfile === true
      ? {
          range: formatRange(meta.meleeRangeMin, meta.meleeRangeMax) ?? "0",
          dice: meleeDice,
          accuracy: `${meleeAcc}+`,
          damage: meleeDamage,
        }
      : null;

  // Rótulo legível da categoria
  let categoryLabel = "Equipamento";
  if (isEnchantment) {
    categoryLabel = "Encantamento";
  } else if (item.category === "spell") {
    categoryLabel = "Feitiço de Combate";
  } else if (item.category === "armor") {
    categoryLabel = meta.shieldReroll === true ? "Escudo" : "Armadura";
  } else if (isFood) {
    categoryLabel = "Provisão";
  } else if (isBackpackPassive) {
    categoryLabel = "Munição";
  } else if (item.category === "weapon") {
    const maxR = typeof meta.rangeMax === "number" ? meta.rangeMax : 0;
    categoryLabel = maxR > 0 ? "Arma à Distância" : "Arma Corpo a Corpo";
  } else if (item.category === "consumable") {
    categoryLabel = "Consumível";
  } else if (item.category === "utility") {
    categoryLabel = "Utilitário";
  }

  // Onde o item atua
  let slotHint = "Equipa na Mão";
  if (isBackpackPassive) {
    slotHint = "Ativo na Mochila";
  } else if (isPureArmor) {
    slotHint = "Equipa no Corpo (Armadura)";
  } else if (canEquipInArmor && canEquipInHands) {
    slotHint = "Equipa na Mão ou Corpo";
  } else if (isFood) {
    slotHint = "Consumível da Mão ou Mochila";
  }

  // Tags táticas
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
  if (isFood) {
    tags.push({ id: "xp", label: `+${foodXpBonus} XP ao Consumir`, tone: "emerald" });
  }
  if (isEnchantment) {
    tags.push({ id: "enchantment", label: "1× por Turno (Mão)", tone: "arcane" });
  }
  if (isBackpackPassive) {
    tags.push({ id: "backpack-passive", label: "Ativo na Mochila", tone: "emerald" });
  }
  if (meta.vault === true) {
    tags.push({ id: "vault", label: "Artefato de Cofre", tone: "arcane" });
  }
  if (meta.starter === true) {
    tags.push({ id: "starter", label: "Inicial", tone: "neutral" });
  }

  // Descrição PT-BR rica
  let description =
    typeof meta.effectPt === "string" && meta.effectPt.trim().length > 0
      ? meta.effectPt.trim()
      : "";

  if (!description) {
    if (armorRoll !== null && armorRoll !== "") {
      description = `Quando sofrer ferimentos, role 1 dado por ferimento; resultados ${armorRoll} anulam o dano.`;
    } else if (weaponStats) {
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
      description = parts.join(" ");
    } else if (typeof meta.heal === "number") {
      description = `Recupera ${meta.heal} ferimento do sobrevivente.`;
    } else {
      description = "Equipamento tático de sobrevivência.";
    }
  }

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
  const isFreeReorganize = Boolean(options.freeReorganizeAllowed);
  const reorgCost = isFreeReorganize ? 0 : 1;
  const canActTurn = sheet.isActiveTurn;
  const hasReorgAp = canActTurn && (isFreeReorganize || sheet.actionsRemaining >= 1);
  const hasActionAp = canActTurn && sheet.actionsRemaining >= 1;
  const notTurnReason = "Aguarde o turno deste sobrevivente.";
  const noApReason = "Sem ações (PA) restantes neste turno.";

  const actions: InventoryActionOption[] = [];
  let note: string | null = null;

  if (slotLocation === "backpack") {
    // 1. Equipar em Armadura (ou trocar com a Armadura equipada)
    if (details.canEquipInArmor) {
      if (!sheet.armor) {
        actions.push({
          id: "equip-armor",
          kind: "equip",
          label: "Equipar no Corpo",
          sublabel: isFreeReorganize ? "Grátis" : "1 PA",
          apCost: reorgCost,
          targetSlot: "armor",
          enabled: hasReorgAp,
          disabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
          tone: "primary",
        });
      } else {
        actions.push({
          id: `swap-armor-${sheet.armor.instanceId}`,
          kind: "swap",
          label: `Trocar com Armadura`,
          sublabel: `${sheet.armor.name} · ${isFreeReorganize ? "Grátis" : "1 PA"}`,
          apCost: reorgCost,
          swapWithInstanceId: sheet.armor.instanceId,
          swapWithName: sheet.armor.name,
          enabled: hasReorgAp,
          disabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
          tone: "primary",
        });
      }
    }

    // 2. Equipar nas Mãos (se houver espaço) ou Trocar diretamente com Mão Esq. / Mão Dir.
    if (details.canEquipInHands) {
      if (sheet.hands.length < sheet.handCapacity) {
        actions.push({
          id: "equip-hands",
          kind: "equip",
          label: "Equipar na Mão",
          sublabel: isFreeReorganize ? "Grátis" : "1 PA",
          apCost: reorgCost,
          targetSlot: "hands",
          enabled: hasReorgAp,
          disabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
          tone: "primary",
        });
      }

      // Troca direta (atomic swap) com cada item equipado nas mãos — funciona mesmo com 2/2 mãos e 5/5 mochila!
      sheet.hands.forEach((handItem, idx) => {
        const handLabel = idx === 0 ? "Mão Esq." : "Mão Dir.";
        actions.push({
          id: `swap-hand-${handItem.instanceId}`,
          kind: "swap",
          label: `Trocar com ${handLabel}`,
          sublabel: `${handItem.name} · ${isFreeReorganize ? "Grátis" : "1 PA"}`,
          apCost: reorgCost,
          swapWithInstanceId: handItem.instanceId,
          swapWithName: handItem.name,
          enabled: hasReorgAp,
          disabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
          tone: sheet.hands.length >= sheet.handCapacity ? "primary" : "neutral",
        });
      });
    } else if (details.isBackpackPassive) {
      note = "Este item fica ativo automaticamente enquanto estiver na Mochila.";
    }

    if (details.isEnchantment) {
      note = "Equipe este encantamento em uma das mãos para poder conjurá-lo.";
    }
  } else {
    // Item equipado em Mão Esq., Mão Dir. ou Armadura
    const hasBackpackSpace = sheet.backpack.length < sheet.backpackCapacity;
    if (hasBackpackSpace) {
      actions.push({
        id: "unequip",
        kind: "unequip",
        label: "Guardar na Mochila",
        sublabel: isFreeReorganize ? "Grátis" : "1 PA",
        apCost: reorgCost,
        enabled: hasReorgAp,
        disabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
        tone: "neutral",
      });
    }

    // Troca direta com itens compatíveis da mochila (essencial quando a mochila está 5/5!)
    const compatibleBackpackItems = sheet.backpack.filter((bpItem) => {
      const bpDetails = resolveItemDetails(bpItem, definitions);
      return slotLocation === "armor" ? bpDetails.canEquipInArmor : bpDetails.canEquipInHands;
    });

    for (const bpItem of compatibleBackpackItems) {
      actions.push({
        id: `swap-bp-${bpItem.instanceId}`,
        kind: "swap",
        label: `Trocar por ${bpItem.name}`,
        sublabel: `Mochila · ${isFreeReorganize ? "Grátis" : "1 PA"}`,
        apCost: reorgCost,
        swapWithInstanceId: bpItem.instanceId,
        swapWithName: bpItem.name,
        enabled: hasReorgAp,
        disabledReason: !canActTurn ? notTurnReason : !hasReorgAp ? noApReason : null,
        tone: !hasBackpackSpace ? "primary" : "neutral",
      });
    }

    if (!hasBackpackSpace && compatibleBackpackItems.length === 0) {
      note =
        "Mochila cheia e nenhum item compatível na mochila para trocar. Você pode descartar um item (0 PA).";
    }
  }

  // 3. Consumir Comida (Maçãs, Carne Seca, Água) — funciona da Mão ou da Mochila!
  if (details.isFood) {
    actions.push({
      id: "consume-food",
      kind: "consume_food",
      label: `Consumir (+${details.foodXpBonus} XP)`,
      sublabel: "1 PA · Descarta a carta",
      apCost: 1,
      xpBonus: details.foodXpBonus,
      enabled: hasActionAp,
      disabledReason: !canActTurn ? notTurnReason : !hasActionAp ? noApReason : null,
      tone: "emerald",
    });
  }

  // 4. Conjurar Encantamento (quando equipado em uma das mãos)
  if (
    details.isEnchantment &&
    details.enchantmentId &&
    (slotLocation === "leftHand" || slotLocation === "rightHand")
  ) {
    const alreadyCast = Boolean(options.castEnchantmentCopyIdsThisTurn?.includes(item.instanceId));
    const isHealingFullHp = details.enchantmentId === "healing" && sheet.health >= sheet.maxHealth;
    const isRepulse = details.enchantmentId === "repulse";
    let castDisabledReason: string | null = null;
    if (!canActTurn) {
      castDisabledReason = notTurnReason;
    } else if (alreadyCast) {
      castDisabledReason = "Esta cópia já foi conjurada neste turno.";
    } else if (!hasActionAp) {
      castDisabledReason = noApReason;
    } else if (isHealingFullHp) {
      castDisabledReason = `${sheet.name} já está com vida máxima.`;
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

    actions.push({
      id: `cast-${details.enchantmentId}`,
      kind: "cast_enchantment",
      label: castLabel,
      sublabel: "1 PA · Barulhenta",
      apCost: 1,
      enchantmentId: details.enchantmentId,
      enabled: castDisabledReason === null,
      disabledReason: castDisabledReason,
      tone: "arcane",
    });
  }

  // 5. Descartar (sempre grátis: 0 PA no turno ativo; concede bônus de descarte quando o item possui)
  actions.push({
    id: "discard",
    kind: "discard",
    label:
      details.isFood && details.foodXpBonus > 0
        ? `Descartar Item (+${details.foodXpBonus} XP)`
        : "Descartar Item",
    sublabel:
      details.isFood && details.foodXpBonus > 0
        ? `0 PA · Grátis · +${details.foodXpBonus} XP`
        : "0 PA · Grátis",
    apCost: 0,
    ...(details.isFood && details.foodXpBonus > 0 ? { xpBonus: details.foodXpBonus } : {}),
    enabled: canActTurn,
    disabledReason: !canActTurn ? notTurnReason : null,
    tone: "danger",
  });

  return {
    details,
    slotLabel: getSlotLabelPt(slotLocation),
    isFreeReorganize,
    actions,
    note,
  };
}

export interface InventoryDragSource {
  readonly instanceId: string;
  readonly item: EquippedItemView;
  readonly slotLocation: ItemSlotLocation;
}

export interface InventoryDropTarget {
  readonly slotLocation: ItemSlotLocation;
  readonly existingItem: EquippedItemView | null;
}

function canItemFitSlot(details: ItemDetailInfo, slot: ItemSlotLocation): boolean {
  switch (slot) {
    case "leftHand":
    case "rightHand":
      return details.canEquipInHands;
    case "armor":
      return details.canEquipInArmor;
    case "backpack":
      return true;
    default:
      return false;
  }
}

/**
 * Resolve qual ação de inventário (equipar, guardar ou substituir/trocar) deve ser
 * disparada ao soltar um item arrastado sobre um espaço do HUD.
 * Retorna `null` se a jogada não for permitida (turno inativo, sem PA, incompatível ou no-op).
 */
export function resolveInventoryDropAction(
  source: InventoryDragSource,
  target: InventoryDropTarget,
  sheet: CharacterSheetViewModel,
  definitions: Readonly<Record<string, ItemDefinition>>,
  options: { readonly freeReorganizeAllowed?: boolean } = {},
): HudInventoryAction | null {
  if (!sheet.isActiveTurn) return null;
  const canReorganize = Boolean(options.freeReorganizeAllowed) || sheet.actionsRemaining >= 1;
  if (!canReorganize) return null;

  if (target.existingItem?.instanceId === source.instanceId) return null;
  if (source.slotLocation === "backpack" && target.slotLocation === "backpack") return null;

  const sourceDetails = resolveItemDetails(source.item, definitions);
  if (!canItemFitSlot(sourceDetails, target.slotLocation)) return null;

  // Espaço de destino ocupado -> substitui o item do destino (troca atômica entre os dois espaços)
  if (target.existingItem) {
    const targetDetails = resolveItemDetails(target.existingItem, definitions);
    if (!canItemFitSlot(targetDetails, source.slotLocation)) return null;
    return {
      type: "swap",
      characterId: sheet.characterId,
      instanceIdA: source.instanceId,
      instanceIdB: target.existingItem.instanceId,
    };
  }

  // Espaço de destino vazio -> move / equipa / guarda na mochila
  if (target.slotLocation === "backpack") {
    if (sheet.backpack.length >= sheet.backpackCapacity) return null;
    return {
      type: "unequip",
      characterId: sheet.characterId,
      instanceId: source.instanceId,
    };
  }

  if (target.slotLocation === "armor") {
    if (source.slotLocation === "armor" || sheet.armor !== null) return null;
    return {
      type: "equip",
      characterId: sheet.characterId,
      instanceId: source.instanceId,
      targetSlot: "armor",
    };
  }

  // leftHand ou rightHand vazio
  if (source.slotLocation === "leftHand" || source.slotLocation === "rightHand") {
    return null;
  }
  if (sheet.hands.length >= sheet.handCapacity) return null;
  return {
    type: "equip",
    characterId: sheet.characterId,
    instanceId: source.instanceId,
    targetSlot: target.slotLocation,
  };
}
