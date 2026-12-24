import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../../packages/engine/scenarios/defaults.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../../../packages/engine/singleplayer/solo.ts";
import {
  computeItemActions,
  formatItemSummaryText,
  resolveInventoryDropAction,
  resolveItemDetails,
} from "../itemDetails.ts";
import type { CharacterSheetViewModel, EquippedItemView } from "../types.ts";

function makeItem(instanceId: string, definitionId: string): EquippedItemView {
  const def = DEFAULT_ITEM_DEFINITIONS[definitionId];
  assert.ok(
    Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, definitionId),
    `Definição de item ausente: ${definitionId}`,
  );
  return {
    instanceId,
    definitionId,
    name: def.name,
    category: def.category,
  };
}

function makeFullInventorySheet(
  overrides: Partial<CharacterSheetViewModel> = {},
): CharacterSheetViewModel {
  return {
    characterId: "clovis",
    name: "Clovis",
    controllerId: "solo-clovis",
    zoneId: "t0:w",
    health: 3,
    maxHealth: 3,
    actionsRemaining: 2,
    xp: 2,
    dangerLevel: "blue",
    pressureLevel: 0,
    isActiveTurn: true,
    unlockedSkills: [],
    hands: [makeItem("hand-0", "short-sword"), makeItem("hand-1", "torch")],
    backpack: [
      makeItem("bp-0", "short-bow"),
      makeItem("bp-1", "great-sword"),
      makeItem("bp-2", "invisibility"),
      makeItem("bp-3", "apples"),
      makeItem("bp-4", "sword"),
    ],
    armor: null,
    handCapacity: 2,
    backpackCapacity: 5,
    actions: [],
    ...overrides,
  };
}

test("resolveItemDetails descreve armas, magias, provisões, tocha, armaduras e munições em PT-BR", () => {
  const shortSword = resolveItemDetails(makeItem("i1", "short-sword"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(shortSword.categoryLabel, "Arma Corpo a Corpo");
  assert.deepEqual(shortSword.weaponStats, { range: "0", dice: "1", accuracy: "4+", damage: "1" });
  assert.ok(shortSword.tags.some((t) => t.id === "dual"));
  assert.ok(shortSword.tags.some((t) => t.id === "door"));

  const shortBow = resolveItemDetails(makeItem("i2", "short-bow"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(shortBow.categoryLabel, "Arma à Distância");
  assert.deepEqual(shortBow.weaponStats, { range: "0–1", dice: "1", accuracy: "3+", damage: "1" });
  assert.ok(shortBow.tags.some((t) => t.id === "ammo" && t.label === "Usa Flechas"));

  const apples = resolveItemDetails(makeItem("i3", "apples"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(apples.categoryLabel, "Provisão");
  assert.equal(apples.isFood, true);
  assert.equal(apples.foodXpBonus, 1);
  assert.match(apples.description, /1 ponto de experiência/i);

  const torch = resolveItemDetails(makeItem("i4", "torch"), DEFAULT_ITEM_DEFINITIONS);
  assert.ok(torch.tags.some((t) => t.id === "light"));
  assert.ok(torch.tags.some((t) => t.id === "search"));
  assert.match(torch.description, /Procura/i);

  const invisibility = resolveItemDetails(makeItem("i5", "invisibility"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(invisibility.categoryLabel, "Encantamento");
  assert.equal(invisibility.isEnchantment, true);
  assert.equal(invisibility.enchantmentId, "invisibility");
  assert.equal(invisibility.weaponStats, null);
  assert.match(invisibility.description, /Apodrecido/i);

  const chainmail = resolveItemDetails(makeItem("i6", "chainmail-armor"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(chainmail.categoryLabel, "Armadura");
  assert.equal(chainmail.armorRoll, "4+");
  assert.equal(chainmail.canEquipInArmor, true);
  assert.equal(chainmail.canEquipInHands, false);

  const shield = resolveItemDetails(makeItem("i7", "shield"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(shield.categoryLabel, "Escudo");
  assert.equal(shield.canEquipInArmor, false);
  assert.equal(shield.canEquipInHands, true);
  assert.equal(shield.slotHint, "Equipa na Mão");

  const arrows = resolveItemDetails(makeItem("i8", "plenty-of-arrows"), DEFAULT_ITEM_DEFINITIONS);
  assert.equal(arrows.categoryLabel, "Munição");
  assert.equal(arrows.isBackpackPassive, true);
  assert.equal(arrows.canEquipInHands, false);

  const summary = formatItemSummaryText(makeItem("i3", "apples"), DEFAULT_ITEM_DEFINITIONS);
  assert.match(summary, /Maçãs/i);
  assert.match(summary, /1 ponto de experiência/i);
});

test("computeItemActions permite troca direta mão ↔ mochila mesmo com mãos 2/2 e mochila 5/5", () => {
  const sheet = makeFullInventorySheet();

  // Clicando na Espada Longa na mochila (com 2/2 mãos ocupadas)
  const bpModel = computeItemActions(
    sheet.backpack[1],
    "backpack",
    sheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.equal(
    bpModel.actions.some((a) => a.kind === "equip"),
    false,
  );
  const swapFromBp = bpModel.actions.filter((a) => a.kind === "swap");
  assert.equal(swapFromBp.length, 2);
  assert.equal(swapFromBp[0].swapWithInstanceId, "hand-0");
  assert.equal(swapFromBp[1].swapWithInstanceId, "hand-1");
  assert.equal(swapFromBp[0].enabled, true);
  assert.equal(swapFromBp[0].apCost, 1);
  assert.ok(bpModel.actions.some((a) => a.kind === "discard" && a.apCost === 0 && a.enabled));

  // Clicando na Espada Curta na Mão Esquerda (com mochila 5/5 cheia)
  const handModel = computeItemActions(sheet.hands[0], "leftHand", sheet, DEFAULT_ITEM_DEFINITIONS);
  assert.equal(
    handModel.actions.some((a) => a.kind === "unequip"),
    false,
  );
  const swapFromHand = handModel.actions.filter((a) => a.kind === "swap");
  assert.equal(swapFromHand.length, 5);
  assert.ok(swapFromHand.every((a) => a.enabled && a.apCost === 1));
});

test("computeItemActions expõe consumir comida, conjurar encantamento e reorganização grátis (0 PA)", () => {
  const sheet = makeFullInventorySheet();

  // Maçãs na mochila: consumir (+1 XP) + trocar + descartar
  const foodModel = computeItemActions(
    sheet.backpack[3],
    "backpack",
    sheet,
    DEFAULT_ITEM_DEFINITIONS,
    { freeReorganizeAllowed: true },
  );
  assert.equal(foodModel.isFreeReorganize, true);
  const consume = foodModel.actions.find((a) => a.kind === "consume_food");
  assert.ok(consume && consume.enabled && consume.apCost === 1 && consume.xpBonus === 1);
  const freeSwap = foodModel.actions.find((a) => a.kind === "swap");
  assert.ok(freeSwap && freeSwap.apCost === 0 && freeSwap.enabled);

  // Invisibilidade equipada na mão: conjurar (1 PA), depois desabilitada se já usada no turno
  const invItem = makeItem("hand-inv", "invisibility");
  const casterSheet = makeFullInventorySheet({
    hands: [invItem, makeItem("hand-1", "torch")],
  });
  const readyCast = computeItemActions(invItem, "leftHand", casterSheet, DEFAULT_ITEM_DEFINITIONS);
  const castBtn = readyCast.actions.find((a) => a.kind === "cast_enchantment");
  assert.ok(castBtn && castBtn.enabled && castBtn.enchantmentId === "invisibility");

  const alreadyCast = computeItemActions(
    invItem,
    "leftHand",
    casterSheet,
    DEFAULT_ITEM_DEFINITIONS,
    { castEnchantmentCopyIdsThisTurn: ["hand-inv"] },
  );
  const castBtnDisabled = alreadyCast.actions.find((a) => a.kind === "cast_enchantment");
  assert.ok(castBtnDisabled && !castBtnDisabled.enabled);
  assert.match(castBtnDisabled.disabledReason ?? "", /já foi conjurada/i);

  // Fora do turno: todas as ações ficam desabilitadas
  const inactiveSheet = makeFullInventorySheet({ isActiveTurn: false });
  const inactiveModel = computeItemActions(
    inactiveSheet.hands[0],
    "leftHand",
    inactiveSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.ok(inactiveModel.actions.every((a) => !a.enabled));
});

test("motor solo executa swap atômico com mãos 2/2 + mochila 5/5, consume_food e discard", () => {
  const base = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "silas"],
    difficulty: "normal",
    seed: 1234,
  });
  const charId = "clovis";
  const fullInv = {
    ...base.match.inventories[charId],
    ownerId: charId,
    handCapacity: 2,
    backpackCapacity: 5,
    hands: [
      { instanceId: "h-sword", definitionId: "short-sword" },
      { instanceId: "h-torch", definitionId: "torch" },
    ],
    armor: null,
    backpack: [
      { instanceId: "b-bow", definitionId: "short-bow" },
      { instanceId: "b-gsword", definitionId: "great-sword" },
      { instanceId: "b-invis", definitionId: "invisibility" },
      { instanceId: "b-apples", definitionId: "apples" },
      { instanceId: "b-sword", definitionId: "sword" },
    ],
  };

  const seededState = {
    ...base,
    match: {
      ...base.match,
      inventories: {
        ...base.match.inventories,
        [charId]: fullInv,
      },
    },
  };

  // 1. Swap atômico: Tocha (mão) ↔ Espada Longa (mochila) com inventário 7/7 cheio
  const swapRes = dispatchSoloCommand(seededState, {
    type: "reorganize",
    operations: [{ type: "swap", instanceIdA: "h-torch", instanceIdB: "b-gsword" }],
  });
  assert.equal(swapRes.ok, true, swapRes.message);
  const invAfterSwap = swapRes.state.match.inventories[charId];
  assert.equal(invAfterSwap.hands.length, 2);
  assert.equal(invAfterSwap.backpack.length, 5);
  assert.ok(invAfterSwap.hands.some((i) => i.instanceId === "b-gsword"));
  assert.ok(invAfterSwap.backpack.some((i) => i.instanceId === "h-torch"));
  assert.equal(swapRes.state.match.characters[charId].actionsRemaining, 2);

  // 2. Consumir Maçãs direto da mochila (+1 XP, -1 PA)
  const xpBefore = swapRes.state.match.characters[charId].xp;
  const foodRes = dispatchSoloCommand(swapRes.state, {
    type: "consume_food",
    instanceId: "b-apples",
  });
  assert.equal(foodRes.ok, true, foodRes.message);
  assert.equal(foodRes.state.match.characters[charId].xp, xpBefore + 1);
  assert.equal(foodRes.state.match.characters[charId].actionsRemaining, 1);
  assert.equal(
    foodRes.state.match.inventories[charId].backpack.some((i) => i.instanceId === "b-apples"),
    false,
  );

  // 3. Descartar item da mochila (0 PA)
  const discardRes = dispatchSoloCommand(foodRes.state, {
    type: "discard",
    instanceId: "b-bow",
  });
  assert.equal(discardRes.ok, true, discardRes.message);
  assert.equal(discardRes.state.match.characters[charId].actionsRemaining, 1);
  assert.equal(
    discardRes.state.match.inventories[charId].backpack.some((i) => i.instanceId === "b-bow"),
    false,
  );
});

test("resolveInventoryDropAction equipa em mão vazia e substitui (swap) quando o slot já está ocupado", () => {
  const sword = makeItem("hand-0", "short-sword");
  const bow = makeItem("bp-0", "short-bow");
  const chainmail = makeItem("bp-armor", "chainmail-armor");
  const arrows = makeItem("bp-arrows", "plenty-of-arrows");
  const torch = makeItem("hand-1", "torch");

  // Caso 1: Mão Esq. ocupada, Mão Dir. vazia -> arrastar Arco Curto da mochila para Mão Dir. vazia
  const oneHandSheet = makeFullInventorySheet({
    hands: [sword],
    backpack: [bow, chainmail, arrows],
    armor: null,
  });
  const equipRight = resolveInventoryDropAction(
    { instanceId: bow.instanceId, item: bow, slotLocation: "backpack" },
    { slotLocation: "rightHand", existingItem: null },
    oneHandSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.deepEqual(equipRight, {
    type: "equip",
    characterId: "clovis",
    instanceId: "bp-0",
    targetSlot: "rightHand",
  });

  // Caso 2: Arrastar Arco Curto da mochila em cima da Mão Esq. ocupada -> substitui (swap)
  const replaceLeft = resolveInventoryDropAction(
    { instanceId: bow.instanceId, item: bow, slotLocation: "backpack" },
    { slotLocation: "leftHand", existingItem: sword },
    oneHandSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.deepEqual(replaceLeft, {
    type: "swap",
    characterId: "clovis",
    instanceIdA: "bp-0",
    instanceIdB: "hand-0",
  });

  // Caso 3: Arrastar da Mão Esq. para Mochila vazia -> desequipar (unequip)
  const unequip = resolveInventoryDropAction(
    { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
    { slotLocation: "backpack", existingItem: null },
    oneHandSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.deepEqual(unequip, {
    type: "unequip",
    characterId: "clovis",
    instanceId: "hand-0",
  });

  // Caso 4: Arrastar da Mão Esq. para item compatível na Mochila -> swap
  const swapToBp = resolveInventoryDropAction(
    { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
    { slotLocation: "backpack", existingItem: bow },
    oneHandSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.deepEqual(swapToBp, {
    type: "swap",
    characterId: "clovis",
    instanceIdA: "hand-0",
    instanceIdB: "bp-0",
  });

  // Caso 5: Arrastar da Mão Esq. para item incompatível na Mochila (armadura pura) -> null
  const invalidSwapWithArmor = resolveInventoryDropAction(
    { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
    { slotLocation: "backpack", existingItem: chainmail },
    oneHandSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.equal(invalidSwapWithArmor, null);

  // Caso 6: Armadura pura na mochila -> slot Armadura vazio equipa; na mão -> null
  const equipArmor = resolveInventoryDropAction(
    { instanceId: chainmail.instanceId, item: chainmail, slotLocation: "backpack" },
    { slotLocation: "armor", existingItem: null },
    oneHandSheet,
    DEFAULT_ITEM_DEFINITIONS,
  );
  assert.deepEqual(equipArmor, {
    type: "equip",
    characterId: "clovis",
    instanceId: "bp-armor",
    targetSlot: "armor",
  });
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: chainmail.instanceId, item: chainmail, slotLocation: "backpack" },
      { slotLocation: "rightHand", existingItem: null },
      oneHandSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Caso 7: Arma no slot de Armadura -> null; munição passiva na mão -> null
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
      { slotLocation: "armor", existingItem: null },
      oneHandSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: arrows.instanceId, item: arrows, slotLocation: "backpack" },
      { slotLocation: "rightHand", existingItem: null },
      oneHandSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Caso 8: Troca entre Mão Esq. e Mão Dir. quando ambas ocupadas -> swap; para outra mão vazia -> null
  const twoHandsSheet = makeFullInventorySheet({ hands: [sword, torch], backpack: [bow] });
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
      { slotLocation: "rightHand", existingItem: torch },
      twoHandsSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    {
      type: "swap",
      characterId: "clovis",
      instanceIdA: "hand-0",
      instanceIdB: "hand-1",
    },
  );
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
      { slotLocation: "rightHand", existingItem: null },
      oneHandSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Caso 9: Sem PA (sem reorganização grátis) -> null; com reorganização grátis -> permitido
  const zeroApSheet = makeFullInventorySheet({
    hands: [sword],
    backpack: [bow],
    actionsRemaining: 0,
  });
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: bow.instanceId, item: bow, slotLocation: "backpack" },
      { slotLocation: "rightHand", existingItem: null },
      zeroApSheet,
      DEFAULT_ITEM_DEFINITIONS,
      { freeReorganizeAllowed: false },
    ),
    null,
  );
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: bow.instanceId, item: bow, slotLocation: "backpack" },
      { slotLocation: "rightHand", existingItem: null },
      zeroApSheet,
      DEFAULT_ITEM_DEFINITIONS,
      { freeReorganizeAllowed: true },
    ),
    {
      type: "equip",
      characterId: "clovis",
      instanceId: "bp-0",
      targetSlot: "rightHand",
    },
  );
});

test("computeItemActions expõe recarga de arma (1 PA ou grátis) e Bílis/Fogo de Dragão", () => {
  const crossbow = makeItem("hand-xbow", "crossbow");
  const torch = makeItem("hand-torch", "torch");
  const bile = makeItem("hand-bile", "dragon-bile");

  const xbowSheet = makeFullInventorySheet({
    hands: [crossbow, torch],
    backpack: [],
  });

  // Besta descarregada sem Free Reload -> 1 PA + tag Descarregada
  const unloadedModel = computeItemActions(
    crossbow,
    "leftHand",
    xbowSheet,
    DEFAULT_ITEM_DEFINITIONS,
    { unloadedWeaponIds: ["hand-xbow"], hasFreeReload: false },
  );
  const reloadBtn = unloadedModel.actions.find((a) => a.kind === "reload_weapon");
  assert.ok(reloadBtn && reloadBtn.enabled && reloadBtn.apCost === 1);
  assert.ok(unloadedModel.details.tags.some((t) => t.id === "unloaded"));

  // Besta descarregada com Free Reload (0 PA) mesmo com actionsRemaining = 0
  const zeroApXbowSheet = makeFullInventorySheet({
    hands: [crossbow, torch],
    backpack: [],
    actionsRemaining: 0,
  });
  const freeReloadModel = computeItemActions(
    crossbow,
    "leftHand",
    zeroApXbowSheet,
    DEFAULT_ITEM_DEFINITIONS,
    { unloadedWeaponIds: ["hand-xbow"], hasFreeReload: true },
  );
  const freeReloadBtn = freeReloadModel.actions.find((a) => a.kind === "reload_weapon");
  assert.ok(freeReloadBtn && freeReloadBtn.enabled && freeReloadBtn.apCost === 0);

  // Tocha equipada com Bílis de Dragão ao alcance -> Acender Fogo de Dragão
  const torchReady = computeItemActions(torch, "rightHand", xbowSheet, DEFAULT_ITEM_DEFINITIONS, {
    canIgniteDragonFire: true,
  });
  const igniteBtn = torchReady.actions.find((a) => a.kind === "ignite_dragon_fire");
  assert.ok(igniteBtn && igniteBtn.enabled && igniteBtn.apCost === 1);

  // Bílis de Dragão equipada -> Arremessar Bílis de Dragão
  const bileSheet = makeFullInventorySheet({
    hands: [bile, torch],
    backpack: [],
  });
  const bileReady = computeItemActions(bile, "leftHand", bileSheet, DEFAULT_ITEM_DEFINITIONS, {
    canThrowDragonBile: true,
  });
  const throwBtn = bileReady.actions.find((a) => a.kind === "throw_dragon_bile");
  assert.ok(throwBtn && throwBtn.enabled && throwBtn.apCost === 1);
});

test("computeItemActions habilita Conjurar Repulsão quando há alvo válido e desabilita quando canCastRepulse é false", () => {
  const repulse = makeItem("hand-repulse", "repulse");
  const sheet = makeFullInventorySheet({
    hands: [repulse, makeItem("hand-1", "torch")],
    backpack: [],
  });

  const enabledModel = computeItemActions(repulse, "leftHand", sheet, DEFAULT_ITEM_DEFINITIONS, {
    canCastRepulse: true,
  });
  const castEnabled = enabledModel.actions.find((a) => a.kind === "cast_enchantment");
  assert.ok(castEnabled && castEnabled.enchantmentId === "repulse");
  assert.equal(castEnabled.enabled, true);
  assert.equal(castEnabled.disabledReason, null);

  const disabledModel = computeItemActions(repulse, "leftHand", sheet, DEFAULT_ITEM_DEFINITIONS, {
    canCastRepulse: false,
  });
  const castDisabled = disabledModel.actions.find((a) => a.kind === "cast_enchantment");
  assert.ok(castDisabled && castDisabled.enchantmentId === "repulse");
  assert.equal(castDisabled.enabled, false);
  assert.match(castDisabled.disabledReason ?? "", /alcance 0–1/i);
});

test("computeItemActions habilita Conjurar Cura quando canCastHealing é true mesmo com conjurador de vida cheia", () => {
  const healing = makeItem("hand-healing", "healing");
  const fullHpSheet = makeFullInventorySheet({
    health: 3,
    maxHealth: 3,
    hands: [healing, makeItem("hand-1", "torch")],
    backpack: [],
  });

  const enabledForAlly = computeItemActions(
    healing,
    "leftHand",
    fullHpSheet,
    DEFAULT_ITEM_DEFINITIONS,
    { canCastHealing: true },
  );
  const castEnabled = enabledForAlly.actions.find((a) => a.kind === "cast_enchantment");
  assert.ok(castEnabled && castEnabled.enchantmentId === "healing");
  assert.equal(castEnabled.enabled, true);
  assert.equal(castEnabled.disabledReason, null);

  const disabledNoneWounded = computeItemActions(
    healing,
    "leftHand",
    fullHpSheet,
    DEFAULT_ITEM_DEFINITIONS,
    { canCastHealing: false },
  );
  const castDisabled = disabledNoneWounded.actions.find((a) => a.kind === "cast_enchantment");
  assert.ok(castDisabled && castDisabled.enchantmentId === "healing");
  assert.equal(castDisabled.enabled, false);
  assert.match(castDisabled.disabledReason ?? "", /sobrevivente ferido/i);
});

test("bodySlotEquipmentId permite Ann equipar Adaga no Corpo (botão e drag-and-drop) e Clovis equipar Escudo no Corpo", () => {
  const dagger = makeItem("bp-dagger", "dagger");
  const shortSword = makeItem("hand-sword", "short-sword");
  const shield = makeItem("bp-shield", "shield");
  const leather = makeItem("armor-leather", "leather-armor");

  // Ann tem bodySlotEquipmentId: "dagger"
  const annSheet = makeFullInventorySheet({
    characterId: "ann",
    name: "Ann",
    bodySlotEquipmentId: "dagger",
    hands: [shortSword],
    backpack: [dagger],
    armor: null,
  });

  const daggerDetailsForAnn = resolveItemDetails(dagger, DEFAULT_ITEM_DEFINITIONS, {
    bodySlotEquipmentId: "dagger",
  });
  assert.equal(daggerDetailsForAnn.canEquipInArmor, true);
  assert.equal(daggerDetailsForAnn.canEquipInHands, true);
  assert.equal(daggerDetailsForAnn.slotHint, "Equipa na Mão ou Corpo");

  const annActions = computeItemActions(dagger, "backpack", annSheet, DEFAULT_ITEM_DEFINITIONS);
  assert.ok(
    annActions.actions.some((a) => a.kind === "equip" && a.targetSlot === "armor" && a.enabled),
    "Ann deve ver opção Equipar no Corpo para Adaga na mochila",
  );

  // Drag-and-drop da Adaga da mochila para slot de Corpo vazio da Ann
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: dagger.instanceId, item: dagger, slotLocation: "backpack" },
      { slotLocation: "armor", existingItem: null },
      annSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    {
      type: "equip",
      characterId: "ann",
      instanceId: "bp-dagger",
      targetSlot: "armor",
    },
  );

  // Drag-and-drop da Adaga da mochila trocando com Armadura de Couro já equipada na Ann
  const annArmoredSheet = { ...annSheet, armor: leather };
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: dagger.instanceId, item: dagger, slotLocation: "backpack" },
      { slotLocation: "armor", existingItem: leather },
      annArmoredSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    {
      type: "swap",
      characterId: "ann",
      instanceIdA: "bp-dagger",
      instanceIdB: "armor-leather",
    },
  );

  // Clovis tem bodySlotEquipmentId: "shield" -> pode equipar Escudo no Corpo, mas NÃO Adaga
  const clovisSheet = makeFullInventorySheet({
    characterId: "clovis",
    name: "Clovis",
    bodySlotEquipmentId: "shield",
    hands: [shortSword],
    backpack: [shield, dagger],
    armor: null,
  });
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: shield.instanceId, item: shield, slotLocation: "backpack" },
      { slotLocation: "armor", existingItem: null },
      clovisSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    {
      type: "equip",
      characterId: "clovis",
      instanceId: "bp-shield",
      targetSlot: "armor",
    },
  );
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: dagger.instanceId, item: dagger, slotLocation: "backpack" },
      { slotLocation: "armor", existingItem: null },
      clovisSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
    "Clovis não deve poder equipar Adaga no espaço de Corpo",
  );
});
