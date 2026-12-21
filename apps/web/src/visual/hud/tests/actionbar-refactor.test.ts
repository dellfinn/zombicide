import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildInventoryActionPayload,
  buildTacticalActionSlots,
  computeSegmentedXpPercent,
  formatSkillCostLabel,
  formatStatsTooltip,
  getSlotShortLabel,
  resolveEquipmentStats,
  resolveInspectedEntry,
  resolveSkillShortcut,
  type EquipmentDefinitionCatalog,
} from "../actionBar/helpers.ts";
import type {
  EquippedItemView,
  FormattedEquipmentSlot,
  HudActionButtonView,
  HudActionKind,
} from "../types.ts";

const TEST_ITEM_DEFINITIONS: EquipmentDefinitionCatalog = {
  eq_short_sword: {
    metadata: { rangeMin: 0, rangeMax: 0, dice: 1, accuracy: 4, damage: 1 },
  },
  eq_short_bow: {
    metadata: { rangeMin: 0, rangeMax: 1, dice: 1, accuracy: 3, damage: 1 },
  },
  eq_chainmail_armor: {
    metadata: { armorRoll: 4 },
  },
  eq_torch: {
    metadata: { illuminates: true },
  },
  eq_apples: {
    metadata: { heal: 1 },
  },
};

function makeItem(
  overrides: Partial<EquippedItemView> & Pick<EquippedItemView, "definitionId" | "name">,
): EquippedItemView {
  return {
    instanceId: overrides.instanceId ?? `inst-${overrides.definitionId}`,
    definitionId: overrides.definitionId,
    name: overrides.name,
    category: overrides.category ?? "weapon",
  };
}

function mkBtn(
  kind: HudActionKind,
  enabled: boolean,
  shortLabel: string = kind,
): HudActionButtonView {
  return {
    kind,
    label: shortLabel,
    shortLabel,
    shortcut: kind[0].toUpperCase(),
    enabled,
    disabledReason: enabled ? null : "Indisponível",
    isPrimary: kind === "attack",
  };
}

describe("ActionBar refactor — pure helpers", () => {
  it("resolveEquipmentStats classifica arma, armadura, tocha, comida e fallback corretamente", () => {
    const sword = makeItem({
      definitionId: "eq_short_sword",
      name: "Espada Curta",
      category: "weapon",
    });
    const swordStats = resolveEquipmentStats(sword, TEST_ITEM_DEFINITIONS);
    assert.equal(swordStats.kind, "weapon");
    assert.equal(swordStats.range, "0");
    assert.equal(swordStats.dice, "1");
    assert.equal(swordStats.accuracy, "4+");
    assert.equal(swordStats.damage, "1");

    const bow = makeItem({
      definitionId: "eq_short_bow",
      name: "Arco Curto",
      category: "weapon",
    });
    const bowStats = resolveEquipmentStats(bow, TEST_ITEM_DEFINITIONS);
    assert.equal(bowStats.kind, "weapon");
    assert.equal(bowStats.range, "0-1");

    const armor = makeItem({
      definitionId: "eq_chainmail_armor",
      name: "Cota de Malha",
      category: "armor",
    });
    const armorStats = resolveEquipmentStats(armor, TEST_ITEM_DEFINITIONS);
    assert.deepEqual(armorStats, { kind: "armor", text: "4+ ARMADURA" });

    const torch = makeItem({
      definitionId: "eq_torch",
      name: "Tocha",
      category: "utility",
    });
    assert.deepEqual(resolveEquipmentStats(torch, TEST_ITEM_DEFINITIONS), {
      kind: "fallback",
      text: "ILUMINAÇÃO",
    });

    const apples = makeItem({
      definitionId: "eq_apples",
      name: "Maçãs",
      category: "food",
    });
    assert.deepEqual(resolveEquipmentStats(apples, TEST_ITEM_DEFINITIONS), {
      kind: "fallback",
      text: "+1 VIDA",
    });

    const unknown = makeItem({
      definitionId: "eq_nonexistent_relic",
      name: "Relíquia Desconhecida",
      category: "relic",
    });
    assert.deepEqual(resolveEquipmentStats(unknown, TEST_ITEM_DEFINITIONS), {
      kind: "fallback",
      text: "RELIC",
    });
  });

  it("formatStatsTooltip formata tooltips consistentes para arma, armadura e fallback", () => {
    const sword = makeItem({ definitionId: "eq_short_sword", name: "Espada Curta" });
    assert.equal(formatStatsTooltip(sword, TEST_ITEM_DEFINITIONS), "Alc 0 · 1D · 4+ · Dano 1");

    const armor = makeItem({
      definitionId: "eq_chainmail_armor",
      name: "Cota de Malha",
      category: "armor",
    });
    assert.equal(formatStatsTooltip(armor, TEST_ITEM_DEFINITIONS), "4+ ARMADURA");

    const torch = makeItem({ definitionId: "eq_torch", name: "Tocha", category: "utility" });
    assert.equal(formatStatsTooltip(torch, TEST_ITEM_DEFINITIONS), "ILUMINAÇÃO");
  });

  it("computeSegmentedXpPercent progride monotonicamente nos 4 níveis e respeita cap em 95%", () => {
    const pNeg = computeSegmentedXpPercent(-5);
    const p0 = computeSegmentedXpPercent(0);
    const p6 = computeSegmentedXpPercent(6);
    const p7 = computeSegmentedXpPercent(7);
    const p18 = computeSegmentedXpPercent(18);
    const p19 = computeSegmentedXpPercent(19);
    const p42 = computeSegmentedXpPercent(42);
    const p43 = computeSegmentedXpPercent(43);
    const p100 = computeSegmentedXpPercent(100);

    assert.equal(pNeg, p0);
    assert.equal(p0, 8);
    assert.ok(p0 < p6 && p6 < p7 && p7 < p18 && p18 < p19 && p19 < p42 && p42 < p43);
    assert.equal(p100, 95);
  });

  it("getSlotShortLabel retorna os rótulos PT-BR esperados para cada slot", () => {
    assert.equal(getSlotShortLabel("leftHand"), "Mão Esquerda");
    assert.equal(getSlotShortLabel("rightHand"), "Mão Direita");
    assert.equal(getSlotShortLabel("armor"), "Armadura");
    assert.equal(getSlotShortLabel("backpack"), "Mochila");
  });

  it("resolveInspectedEntry encontra item no slot correspondente e retorna null quando divergente", () => {
    const left = makeItem({ instanceId: "i1", definitionId: "eq_short_sword", name: "Espada" });
    const right = makeItem({ instanceId: "i2", definitionId: "eq_torch", name: "Tocha" });
    const armor = makeItem({ instanceId: "i3", definitionId: "eq_chainmail_armor", name: "Cota" });
    const bagItem = makeItem({ instanceId: "i4", definitionId: "eq_short_bow", name: "Arco" });
    const backpackSlots: FormattedEquipmentSlot[] = [
      { slotIndex: 0, item: bagItem, emptyLabel: "Espaço 1 livre" },
      { slotIndex: 1, item: null, emptyLabel: "Espaço 2 livre" },
    ];

    assert.deepEqual(
      resolveInspectedEntry(
        { instanceId: "i1", slotLocation: "leftHand" },
        left,
        right,
        armor,
        backpackSlots,
      ),
      { item: left, slotLocation: "leftHand" },
    );
    assert.deepEqual(
      resolveInspectedEntry(
        { instanceId: "i2", slotLocation: "rightHand" },
        left,
        right,
        armor,
        backpackSlots,
      ),
      { item: right, slotLocation: "rightHand" },
    );
    assert.deepEqual(
      resolveInspectedEntry(
        { instanceId: "i3", slotLocation: "armor" },
        left,
        right,
        armor,
        backpackSlots,
      ),
      { item: armor, slotLocation: "armor" },
    );
    assert.deepEqual(
      resolveInspectedEntry(
        { instanceId: "i4", slotLocation: "backpack" },
        left,
        right,
        armor,
        backpackSlots,
      ),
      { item: bagItem, slotLocation: "backpack" },
    );
    assert.equal(
      resolveInspectedEntry(
        { instanceId: "i1", slotLocation: "rightHand" },
        left,
        right,
        armor,
        backpackSlots,
      ),
      null,
    );
    assert.equal(resolveInspectedEntry(null, left, right, armor, backpackSlots), null);
  });

  it("buildInventoryActionPayload mapeia todas as opções de inventário para o payload tipado", () => {
    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-equip",
        kind: "equip",
        label: "Equipar",
        enabled: true,
        disabledReason: null,
        targetSlot: "hands",
        apCost: 1,
        tone: "primary",
      }),
      { type: "equip", characterId: "c1", instanceId: "item-1", targetSlot: "hands" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-unequip",
        kind: "unequip",
        label: "Guardar",
        enabled: true,
        disabledReason: null,
        apCost: 1,
        tone: "neutral",
      }),
      { type: "unequip", characterId: "c1", instanceId: "item-1" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-swap",
        kind: "swap",
        label: "Trocar",
        enabled: true,
        disabledReason: null,
        swapWithInstanceId: "item-2",
        swapWithName: "Tocha",
        apCost: 1,
        tone: "primary",
      }),
      { type: "swap", characterId: "c1", instanceIdA: "item-1", instanceIdB: "item-2" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-discard",
        kind: "discard",
        label: "Descartar",
        enabled: true,
        disabledReason: null,
        apCost: 0,
        tone: "danger",
      }),
      { type: "discard", characterId: "c1", instanceId: "item-1" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-food",
        kind: "consume_food",
        label: "Consumir",
        enabled: true,
        disabledReason: null,
        apCost: 1,
        xpBonus: 3,
        tone: "emerald",
      }),
      { type: "consume_food", characterId: "c1", instanceId: "item-1" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-enchant",
        kind: "cast_enchantment",
        label: "Conjurar",
        enabled: true,
        disabledReason: null,
        enchantmentId: "healing",
        apCost: 1,
        tone: "arcane",
      }),
      {
        type: "cast_enchantment",
        characterId: "c1",
        enchantmentId: "healing",
        copyInstanceId: "item-1",
      },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-reload",
        kind: "reload_weapon",
        label: "Recarregar Besta",
        enabled: true,
        disabledReason: null,
        apCost: 1,
        tone: "primary",
      }),
      { type: "reload_weapon", characterId: "c1", weaponInstanceId: "item-1" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-bile",
        kind: "throw_dragon_bile",
        label: "Arremessar Bílis de Dragão",
        enabled: true,
        disabledReason: null,
        apCost: 1,
        tone: "emerald",
      }),
      { type: "throw_dragon_bile", characterId: "c1", instanceId: "item-1" },
    );

    assert.deepEqual(
      buildInventoryActionPayload("c1", "item-1", {
        id: "act-fire",
        kind: "ignite_dragon_fire",
        label: "Acender Fogo de Dragão",
        enabled: true,
        disabledReason: null,
        apCost: 1,
        tone: "danger",
      }),
      { type: "ignite_dragon_fire", characterId: "c1", instanceId: "item-1" },
    );
  });

  it("buildTacticalActionSlots preserva ordem, atalhos, rótulo dinâmico de interact e estado busy", () => {
    const byKind = new Map<HudActionKind, HudActionButtonView>([
      ["move", mkBtn("move", true, "Mover")],
      ["attack", mkBtn("attack", true, "Atacar")],
      ["search", mkBtn("search", false, "Buscar")],
      ["open_door", mkBtn("open_door", true, "Porta")],
      ["trade", mkBtn("trade", true, "Trocar")],
      ["interact", mkBtn("interact", true, "Objetivo")],
      ["make_noise", mkBtn("make_noise", true, "Barulho")],
    ]);

    const slots = buildTacticalActionSlots(byKind, "attack");
    assert.deepEqual(
      slots.map((s) => [s.id, s.shortcut, s.label, s.highlight]),
      [
        ["move", "M", "MOVER", false],
        ["attack", "A", "...", true],
        ["search", "B", "BUSCAR", false],
        ["open_door", "P", "PORTA", false],
        ["trade", "T", "TROCAR", false],
        ["make_noise", "N", "BARULHO", false],
        ["interact", "F", "OBJETIVO", true],
      ],
    );
  });

  it("resolveSkillShortcut e formatSkillCostLabel seguem o contrato de habilidades ativáveis", () => {
    assert.equal(resolveSkillShortcut(0), "H");
    assert.equal(resolveSkillShortcut(1), "2");
    assert.equal(resolveSkillShortcut(2), "3");
    assert.equal(formatSkillCostLabel(0), "Grátis");
    assert.equal(formatSkillCostLabel(1), "1 PA");
  });
});
