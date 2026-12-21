import test from "node:test";
import assert from "node:assert/strict";
import {
  awardSurvivorXp,
  CORE_SURVIVOR_DEFINITIONS,
  CORE_SURVIVOR_IDS,
  CORE_SURVIVOR_SKILL_TREES,
  createSurvivorState,
  getDangerLevelForXp,
  isKnownSkillId,
  selectTierSkill,
  startSurvivorTurn,
} from "../index.ts";

void test("getDangerLevelForXp respeita os limiares oficiais de Black Plague (p. 16)", () => {
  assert.equal(getDangerLevelForXp(-5), "blue");
  assert.equal(getDangerLevelForXp(0), "blue");
  assert.equal(getDangerLevelForXp(6), "blue");
  assert.equal(getDangerLevelForXp(7), "yellow");
  assert.equal(getDangerLevelForXp(18), "yellow");
  assert.equal(getDangerLevelForXp(19), "orange");
  assert.equal(getDangerLevelForXp(42), "orange");
  assert.equal(getDangerLevelForXp(43), "red");
  assert.equal(getDangerLevelForXp(99), "red");
});

void test("awardSurvivorXp: cruzar Blue -> Yellow (6 -> 7) concede +1 AP imediato no turno atual", () => {
  const base = createSurvivorState("clovis", { controllerId: "p1", zoneId: "Z1", xp: 6 });
  assert.equal(base.dangerLevel, "blue");
  assert.equal(base.actionsRemaining, 3);

  const res = awardSurvivorXp(base, 1);
  assert.equal(res.previousXp, 6);
  assert.equal(res.newXp, 7);
  assert.equal(res.previousDangerLevel, "blue");
  assert.equal(res.newDangerLevel, "yellow");
  assert.deepEqual(res.crossedLevels, ["yellow"]);
  assert.equal(res.immediateBonusActions, 1);
  assert.equal(res.survivor.actionsRemaining, 4);
  assert.ok(res.survivor.unlockedSkillIds.includes("plus_1_action"));
  assert.deepEqual(res.pendingSkillChoices, []);
});

void test("awardSurvivorXp: cruzar 18 -> 19 abre escolha Orange (2 opções) sem escolher silenciosamente", () => {
  const yellow = createSurvivorState("silas", { controllerId: "p1", zoneId: "Z1", xp: 18 });
  assert.equal(yellow.dangerLevel, "yellow");

  const res = awardSurvivorXp(yellow, 1);
  assert.equal(res.newDangerLevel, "orange");
  assert.equal(res.immediateBonusActions, 0);
  assert.equal(res.pendingSkillChoices.length, 1);
  assert.equal(res.pendingSkillChoices[0].tier, "orange");
  assert.deepEqual(res.pendingSkillChoices[0].options, [
    "plus_1_free_ranged_action",
    "point_blank",
  ]);
  // Nenhuma das duas opções foi desbloqueada automaticamente
  assert.equal(res.survivor.unlockedSkillIds.includes("plus_1_free_ranged_action"), false);
  assert.equal(res.survivor.unlockedSkillIds.includes("point_blank"), false);
});

void test("awardSurvivorXp: cruzar 42 -> 43 abre escolha Red (3 opções) sem escolher silenciosamente", () => {
  const orange = createSurvivorState("samson", { controllerId: "p1", zoneId: "Z1", xp: 42 });
  const res = awardSurvivorXp(orange, 1);

  assert.equal(res.newDangerLevel, "red");
  assert.equal(res.immediateBonusActions, 0);
  const redPending = res.pendingSkillChoices.find((c) => c.tier === "red");
  assert.ok(redPending);
  assert.equal(redPending.options.length, 3);
  assert.deepEqual(redPending.options, [
    "plus_1_damage_melee",
    "plus_1_free_combat_action",
    "barbarian",
  ]);
});

void test("awardSurvivorXp: salto múltiplo 5 -> 20 concede Yellow +1 AP imediato E abre escolha Orange", () => {
  const blue = createSurvivorState("ann", { controllerId: "p1", zoneId: "Z1", xp: 5 });
  const res = awardSurvivorXp(blue, 15);

  assert.equal(res.newXp, 20);
  assert.equal(res.newDangerLevel, "orange");
  assert.deepEqual(res.crossedLevels, ["yellow", "orange"]);
  assert.equal(res.immediateBonusActions, 1);
  assert.equal(res.survivor.actionsRemaining, 4);
  assert.ok(res.survivor.unlockedSkillIds.includes("plus_1_action"));
  assert.equal(res.pendingSkillChoices.length, 1);
  assert.equal(res.pendingSkillChoices[0].tier, "orange");
  assert.equal(res.pendingSkillChoices[0].options.length, 2);
});

void test("awardSurvivorXp: salto múltiplo 0 -> 45 abre escolhas Orange e Red simultaneamente", () => {
  const blue = createSurvivorState("nelly", { controllerId: "p1", zoneId: "Z1" });
  const res = awardSurvivorXp(blue, 45);

  assert.deepEqual(res.crossedLevels, ["yellow", "orange", "red"]);
  assert.equal(res.immediateBonusActions, 1);
  assert.equal(res.pendingSkillChoices.length, 2);
  assert.equal(res.pendingSkillChoices[0].tier, "orange");
  assert.equal(res.pendingSkillChoices[1].tier, "red");
});

void test("awardSurvivorXp: delta <= 0 ou não inteiro não altera estado", () => {
  const base = createSurvivorState("baldric", { controllerId: "p1", zoneId: "Z1", xp: 3 });
  assert.equal(awardSurvivorXp(base, 0).survivor, base);
  assert.equal(awardSurvivorXp(base, -2).survivor, base);
  assert.equal(awardSurvivorXp(base, 1.5).survivor, base);
});

void test("selectTierSkill: valida opção válida, rejeita outro personagem, tier não atingido e escolha duplicada", () => {
  const blue = createSurvivorState("clovis", { controllerId: "p1", zoneId: "Z1", xp: 10 });

  // Tier ainda não atingido (Clovis está em Yellow, tentando Orange)
  const tooEarly = selectTierSkill(blue, "orange", "swordmaster");
  assert.equal(tooEarly.ok, false);
  if (!tooEarly.ok) {
    assert.equal(tooEarly.errorCode, "TIER_NOT_REACHED");
  }

  // Sobe para Orange (19 XP)
  const orange = awardSurvivorXp(blue, 9).survivor;

  // Opção de outro personagem (ex.: spellbook é do Baldric, não do Clovis)
  const wrongSkill = selectTierSkill(orange, "orange", "spellbook");
  assert.equal(wrongSkill.ok, false);
  if (!wrongSkill.ok) {
    assert.equal(wrongSkill.errorCode, "INVALID_SKILL_FOR_TIER");
  }

  // Escolha válida no Orange (+1 free Melee Action credita imediatamente ação livre tipada)
  const picked = selectTierSkill(orange, "orange", "plus_1_free_melee_action");
  assert.equal(picked.ok, true);
  if (picked.ok) {
    assert.ok(picked.survivor.unlockedSkillIds.includes("plus_1_free_melee_action"));
    assert.equal(picked.survivor.selectedTierSkills?.orange, "plus_1_free_melee_action");
    assert.equal(picked.remainingPendingChoices.length, 0);
    assert.equal(picked.survivor.typedFreeActionsRemaining?.melee, 1);

    // Impede escolher 2 vezes no mesmo tier
    const duplicate = selectTierSkill(picked.survivor, "orange", "swordmaster");
    assert.equal(duplicate.ok, false);
    if (!duplicate.ok) {
      assert.equal(duplicate.errorCode, "TIER_ALREADY_SELECTED");
    }
  }
});

void test("CORE_SURVIVOR_SKILL_TREES: verifica as 6 árvores oficiais contra as fichas de Black Plague", () => {
  const sortedIds = [...CORE_SURVIVOR_IDS];
  Array.prototype.sort.call(sortedIds);
  assert.deepEqual(sortedIds, ["ann", "baldric", "clovis", "nelly", "samson", "silas"]);

  for (const id of CORE_SURVIVOR_IDS) {
    const tree = CORE_SURVIVOR_SKILL_TREES[id];
    const def = CORE_SURVIVOR_DEFINITIONS[id];
    assert.equal(tree.yellow, "plus_1_action");
    assert.equal(tree.orange.length, 2, `${id} deve ter exatamente 2 opções no Orange`);
    assert.equal(tree.red.length, 3, `${id} deve ter exatamente 3 opções no Red`);
    assert.ok(isKnownSkillId(tree.blue));
    assert.ok(isKnownSkillId(tree.yellow));
    for (const s of [...tree.orange, ...tree.red]) {
      assert.ok(isKnownSkillId(s), `Skill desconhecida ${s} em ${id}`);
    }
    assert.equal(def.maxHealth, 3);
    assert.equal(def.baseActionsPerTurn, 3);
  }

  // Conferência exata das 6 fichas oficiais (references/characters/id-*.webp)
  assert.equal(CORE_SURVIVOR_SKILL_TREES.ann.blue, "bloodlust_melee");
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.ann.orange, [
    "plus_1_free_magic_action",
    "plus_1_free_melee_action",
  ]);
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.ann.red, [
    "plus_1_free_combat_action",
    "plus_1_to_dice_roll_combat",
    "roll_6_plus_1_die_combat",
  ]);

  assert.equal(CORE_SURVIVOR_SKILL_TREES.baldric.blue, "spellcaster");
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.baldric.orange, [
    "plus_1_free_magic_action",
    "spellbook",
  ]);
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.baldric.red, [
    "plus_1_die_magic",
    "plus_1_free_combat_action",
    "plus_1_to_dice_roll_melee",
  ]);

  assert.equal(CORE_SURVIVOR_SKILL_TREES.clovis.blue, "plus_1_die_melee");
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.clovis.orange, [
    "plus_1_free_melee_action",
    "swordmaster",
  ]);
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.clovis.red, [
    "plus_1_free_combat_action",
    "plus_1_to_dice_roll_combat",
    "hit_and_run",
  ]);

  assert.equal(CORE_SURVIVOR_SKILL_TREES.nelly.blue, "plus_1_free_move_action");
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.nelly.orange, ["bloodlust_melee", "slippery"]);
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.nelly.red, [
    "plus_1_free_combat_action",
    "plus_1_to_dice_roll_combat",
    "hit_and_run",
  ]);

  assert.equal(CORE_SURVIVOR_SKILL_TREES.samson.blue, "iron_hide");
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.samson.orange, [
    "plus_1_die_combat",
    "plus_1_to_dice_roll_melee",
  ]);
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.samson.red, [
    "plus_1_damage_melee",
    "plus_1_free_combat_action",
    "barbarian",
  ]);

  assert.equal(CORE_SURVIVOR_SKILL_TREES.silas.blue, "plus_1_to_dice_roll_ranged");
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.silas.orange, [
    "plus_1_free_ranged_action",
    "point_blank",
  ]);
  assert.deepEqual(CORE_SURVIVOR_SKILL_TREES.silas.red, [
    "plus_1_die_ranged",
    "plus_1_free_combat_action",
    "iron_rain",
  ]);
});

void test("startSurvivorTurn restaura AP (3 ou 4 + Born leader) e ações livres tipadas", () => {
  const s = createSurvivorState("nelly", { controllerId: "p1", zoneId: "Z1", xp: 10 });
  const drained = {
    ...s,
    actionsRemaining: 0,
    typedFreeActionsRemaining: {},
    bornLeaderBonusActions: 1,
    usedOncePerTurnSkills: ["shove" as const],
  };
  const fresh = startSurvivorTurn(drained);
  assert.equal(fresh.actionsRemaining, 5); // 3 base + 1 yellow + 1 born leader
  assert.equal(fresh.typedFreeActionsRemaining?.move, 1);
  assert.equal(fresh.bornLeaderBonusActions, 0);
  assert.deepEqual(fresh.usedOncePerTurnSkills, []);
});
