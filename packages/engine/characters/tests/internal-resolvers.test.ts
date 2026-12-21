import assert from "node:assert/strict";
import test from "node:test";
import * as charactersBarrel from "../index.ts";
import * as charactersFacade from "../resolvers.ts";
import { createSurvivorState } from "../progression.ts";
import {
  hasSkill,
  hasUsedOncePerTurn,
  markUsedOncePerTurn,
  matchesCombatType,
} from "../internal/helpers.ts";
import { getSurvivorCombatModifiers } from "../internal/combatModifiers.ts";
import {
  getAllowedActionTypesForKind,
  getAllowedActionTypesForSkill,
} from "../internal/freeActions.ts";
import { resolveSpecialSkillAction } from "../internal/specialSkills.ts";
import type { CharacterState } from "../types.ts";

function makeCustomSurvivor(overrides: Partial<CharacterState> = {}): CharacterState {
  const base = createSurvivorState("samson", { controllerId: "p1", zoneId: "z1" });
  return {
    ...base,
    ...overrides,
  };
}

void test("characters/internal/helpers: utilitários de skill e once-per-turn", () => {
  const survivor = makeCustomSurvivor({ unlockedSkillIds: ["sprint", "plus_1_die_melee"] });
  assert.equal(hasSkill(survivor, "sprint"), true);
  assert.equal(hasSkill(survivor, "jump"), false);
  assert.equal(hasUsedOncePerTurn(survivor, "sprint"), false);

  const used = markUsedOncePerTurn(survivor, "sprint");
  assert.deepEqual(used, ["sprint"]);
  // Não duplica se já marcado
  const usedAgain = markUsedOncePerTurn({ ...survivor, usedOncePerTurnSkills: used }, "sprint");
  assert.deepEqual(usedAgain, ["sprint"]);

  assert.equal(matchesCombatType("combat", "magic"), true);
  assert.equal(matchesCombatType("melee", "melee"), true);
  assert.equal(matchesCombatType("melee", "ranged"), false);
});

void test("characters/internal/combatModifiers: Dual Frenzy, Point-Blank, Barbarian e plus_1_damage_with_equipment", () => {
  const survivor = makeCustomSurvivor({
    health: 1,
    maxHealth: 3,
    unlockedSkillIds: [
      "plus_1_die_melee",
      "frenzy_combat",
      "plus_1_damage_with_equipment",
      "barbarian",
      "point_blank",
    ],
    skillParameters: { plus_1_damage_with_equipment: "hammer" },
  });

  // 2 ferimentos * Dual (2x) = +4 Frenzy + 2 (+1 die Dual) = +6 extraDice; Barbarian substitui baseDice (2 -> 5)
  const meleeMods = getSurvivorCombatModifiers(survivor, {
    actionType: "melee",
    isDual: true,
    baseDice: 2,
    baseDamage: 2,
    targetZoneZombieCount: 5,
    equipmentId: "hammer",
  });
  assert.equal(meleeMods.extraDice, 6);
  assert.equal(meleeMods.effectiveDice, 11);
  assert.equal(meleeMods.damageBonus, 1);
  assert.equal(meleeMods.effectiveDamage, 3);

  // Point-blank a distância 0 libera escolha de alvos e ignora friendly fire; a distância 1 não
  const pbRange0 = getSurvivorCombatModifiers(survivor, {
    actionType: "ranged",
    range: 0,
    baseMinRange: 1,
  });
  assert.equal(pbRange0.effectiveMinRange, 0);
  assert.equal(pbRange0.canChooseTargetsFreely, true);
  assert.equal(pbRange0.ignoreFriendlyFire, true);

  const pbRange1 = getSurvivorCombatModifiers(survivor, {
    actionType: "ranged",
    range: 1,
    baseMinRange: 1,
  });
  assert.equal(pbRange1.effectiveMinRange, 0);
  assert.equal(pbRange1.canChooseTargetsFreely, false);
  assert.equal(pbRange1.ignoreFriendlyFire, false);
});

void test("characters/internal/freeActions e specialSkills: mapeamento de tipos e grupos de habilidades", () => {
  assert.deepEqual(getAllowedActionTypesForKind("combat"), ["melee", "ranged", "magic"]);
  assert.deepEqual(getAllowedActionTypesForKind("search"), ["search"]);
  assert.deepEqual(getAllowedActionTypesForSkill("spellcaster"), ["magic", "enchantment"]);

  const survivor = makeCustomSurvivor({
    actionsRemaining: 2,
    unlockedSkillIds: ["loud", "lock_it_down", "is_that_all_youve_got"],
  });

  // Grupo crowd control: loud (once per turn)
  const loud1 = resolveSpecialSkillAction(survivor, { skillId: "loud" });
  assert.equal(loud1.ok, true);
  assert.equal(loud1.apCost, 0);
  const loud2 = resolveSpecialSkillAction(loud1.survivor, { skillId: "loud" });
  assert.equal(loud2.ok, false);
  assert.equal(loud2.errorCode, "SKILL_ALREADY_USED_THIS_TURN");

  // Grupo door: lock_it_down exige porta aberta
  const closedErr = resolveSpecialSkillAction(survivor, {
    skillId: "lock_it_down",
    doorId: "d1",
    doorCurrentlyOpen: false,
  });
  assert.equal(closedErr.ok, false);
  assert.equal(closedErr.errorCode, "DOOR_NOT_OPEN");

  // Grupo support: is_that_all_youve_got limita ao mínimo entre cartas descartadas e ferimentos recebidos
  const negate = resolveSpecialSkillAction(survivor, {
    skillId: "is_that_all_youve_got",
    discardedEquipmentIds: ["c1", "c2", "c3"],
    incomingWounds: 2,
  });
  assert.equal(negate.ok, true);
  assert.equal(negate.negatedWounds, 2);
});

void test("characters barrel e resolvers fachada preservam todos os 9 exports públicos", () => {
  const expected = [
    "getSurvivorCombatModifiers",
    "getSurvivorDefenseModifiers",
    "getSurvivorFreeActions",
    "canUseTypedFreeAction",
    "consumeTypedFreeAction",
    "getSurvivorMovementModifiers",
    "getSurvivorSearchModifiers",
    "resolveAfterAttackHook",
    "resolveSpecialSkillAction",
  ] as const;

  for (const name of expected) {
    assert.ok(name in charactersFacade, `Faltando export "${name}" em resolvers.ts`);
    assert.ok(name in charactersBarrel, `Faltando export "${name}" em characters/index.ts`);
    assert.equal(
      (charactersBarrel as Record<string, unknown>)[name],
      (charactersFacade as Record<string, unknown>)[name],
    );
  }
});
