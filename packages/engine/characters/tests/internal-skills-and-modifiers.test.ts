import assert from "node:assert/strict";
import test from "node:test";
import * as charactersIndex from "../index.ts";
import * as combatModifiersModule from "../internal/combatModifiers.ts";
import {
  createCombatModifierAccumulator,
  finalizeCombatModifiers,
} from "../internal/modifiers/accumulator.ts";
import {
  getSurvivorDefenseModifiers,
  resolveAfterAttackHook,
} from "../internal/modifiers/defenseAndHooks.ts";
import {
  applyCombatSkillToAccumulator,
  applyDiceAndDamageModifier,
  applySpecialCombatModifier,
  applyTargetingAndRangeModifier,
  getSurvivorCombatModifiers,
} from "../internal/modifiers/offenseModifiers.ts";
import { resolveCrowdControlSpecialSkill } from "../internal/skills/crowdControlSkills.ts";
import { resolveDoorSpecialSkill } from "../internal/skills/doorSkills.ts";
import {
  BLOODLUST_FREE_ACTION_MAP,
  resolveMovementSpecialSkill,
} from "../internal/skills/movementSkills.ts";
import { resolveSupportSpecialSkill } from "../internal/skills/supportSkills.ts";
import * as specialSkillsModule from "../internal/specialSkills.ts";
import { createSurvivorState } from "../progression.ts";
import { getSkillMetadata } from "../skills-registry.ts";
import type { CharacterState } from "../types.ts";

function makeSurvivor(overrides: Partial<CharacterState> = {}): CharacterState {
  const base = createSurvivorState("samson", { controllerId: "p1", zoneId: "z1" });
  return { ...base, ...overrides };
}

void test("characters/internal/skills/movementSkills: Bloodlust, Charge, Sprint e Jump com penalidade", () => {
  assert.equal(BLOODLUST_FREE_ACTION_MAP.bloodlust_melee, "melee");
  assert.equal(BLOODLUST_FREE_ACTION_MAP.bloodlust_magic, "magic");

  const survivor = makeSurvivor({
    actionsRemaining: 3,
    unlockedSkillIds: ["bloodlust_ranged", "charge", "sprint", "jump"],
  });

  const bloodlust = resolveMovementSpecialSkill(survivor, {
    skillId: "bloodlust_ranged",
    targetZoneId: "z3",
    distance: 2,
    targetZoneZombieCount: 1,
  });
  assert.equal(bloodlust.ok, true);
  assert.equal(bloodlust.apCost, 1);
  assert.equal(bloodlust.grantedFreeAction, "ranged");
  assert.equal(bloodlust.survivor.typedFreeActionsRemaining?.ranged, 1);

  const chargeFail = resolveMovementSpecialSkill(survivor, {
    skillId: "charge",
    targetZoneId: "z2",
    distance: 1,
    targetZoneZombieCount: 0,
  });
  assert.equal(chargeFail.ok, false);
  assert.equal(chargeFail.errorCode, "TARGET_ZONE_HAS_NO_ZOMBIES");

  const jumpFailAp = resolveMovementSpecialSkill(
    makeSurvivor({ actionsRemaining: 2, unlockedSkillIds: ["jump"] }),
    {
      skillId: "jump",
      targetZoneId: "z3",
      distance: 2,
      hasLineOfSight: true,
      startingZoneZombieCount: 2,
    },
  );
  assert.equal(jumpFailAp.ok, false);
  assert.equal(jumpFailAp.errorCode, "INSUFFICIENT_ACTIONS");

  const sprintOk = resolveMovementSpecialSkill(survivor, {
    skillId: "sprint",
    targetZoneId: "z4",
    distance: 3,
  });
  assert.equal(sprintOk.ok, true);
  assert.equal(sprintOk.survivor.actionsRemaining, 2);
  assert.equal(sprintOk.survivor.usedOncePerTurnSkills?.includes("sprint"), true);
});

void test("characters/internal/skills/{crowdControl,support,door}: validações e efeitos puros", () => {
  const survivor = makeSurvivor({
    actionsRemaining: 2,
    unlockedSkillIds: ["shove", "taunt", "born_leader", "lifesaver", "medic", "break_in"],
    typedFreeActionsRemaining: { open_door: 1 },
  });

  const shoveBlocked = resolveCrowdControlSpecialSkill(survivor, {
    skillId: "shove",
    targetZoneId: "z2",
    distance: 1,
    hasClearPath: false,
    zombiesInCurrentZone: 2,
  });
  assert.equal(shoveBlocked.ok, false);
  assert.equal(shoveBlocked.errorCode, "PATH_BLOCKED");

  const tauntOk = resolveCrowdControlSpecialSkill(survivor, {
    skillId: "taunt",
    targetZoneId: "z5",
    hasLineOfSight: true,
    zombiesInTargetZone: 3,
  });
  assert.equal(tauntOk.ok, true);
  assert.equal(tauntOk.tauntedZombieCount, 3);

  const vaultDenied = resolveSupportSpecialSkill(survivor, {
    skillId: "lifesaver",
    sourceZoneId: "vault:1",
    distance: 1,
    hasClearPath: true,
    involvesVault: true,
    zombiesInSourceZone: 1,
    rescuedSurvivorIds: ["ann"],
  });
  assert.equal(vaultDenied.ok, false);
  assert.equal(vaultDenied.errorCode, "PATH_BLOCKED");

  const medicOk = resolveSupportSpecialSkill(survivor, {
    skillId: "medic",
    targetSurvivorId: "ann",
    sameZone: true,
    targetWounds: 1,
  });
  assert.equal(medicOk.ok, true);
  assert.equal(medicOk.healedWounds, 1);

  const breakInFree = resolveDoorSpecialSkill(survivor, {
    skillId: "break_in",
    doorId: "d1",
  });
  assert.equal(breakInFree.ok, true);
  assert.equal(breakInFree.apCost, 0);
  assert.equal(breakInFree.makesNoise, false);
  assert.equal(breakInFree.survivor.typedFreeActionsRemaining?.open_door ?? 0, 0);

  const breakInAp = resolveDoorSpecialSkill(breakInFree.survivor, {
    skillId: "break_in",
    doorId: "d2",
  });
  assert.equal(breakInAp.ok, true);
  assert.equal(breakInAp.apCost, 1);
  assert.equal(breakInAp.survivor.actionsRemaining, 1);
});

void test("characters/internal/modifiers/{accumulator,offenseModifiers,defenseAndHooks}: decomposição por categoria", () => {
  const survivor = makeSurvivor({
    health: 2,
    maxHealth: 3,
    unlockedSkillIds: [
      "marksman",
      "plus_1_max_range",
      "free_reload",
      "reaper_ranged",
      "hit_and_run",
    ],
  });

  const acc = createCombatModifierAccumulator("ranged");
  const plusDieMeta = getSkillMetadata("plus_1_die_ranged");
  assert.ok(plusDieMeta);
  assert.equal(
    applyDiceAndDamageModifier(acc, plusDieMeta, survivor, { actionType: "ranged" }, 1, 2),
    true,
  );
  assert.equal(applyTargetingAndRangeModifier(acc, "marksman", { actionType: "ranged" }), true);
  const freeReloadMeta = getSkillMetadata("free_reload");
  assert.ok(freeReloadMeta);
  assert.equal(applySpecialCombatModifier(acc, freeReloadMeta, "ranged"), true);

  applyCombatSkillToAccumulator(acc, "plus_1_max_range", survivor, { actionType: "ranged" }, 1, 1);

  const finalized = finalizeCombatModifiers(acc, {
    actionType: "ranged",
    baseDice: 2,
    baseDamage: 1,
    baseMaxRange: 2,
  });
  assert.equal(finalized.extraDice, 2);
  assert.equal(finalized.effectiveDice, 4);
  assert.equal(finalized.effectiveMaxRange, 3);
  assert.equal(finalized.canChooseTargetsFreely, true);
  assert.equal(finalized.ignoreFriendlyFire, true);
  assert.equal(finalized.freeReload, true);

  const defense = getSurvivorDefenseModifiers(
    makeSurvivor({ unlockedSkillIds: ["iron_hide", "lucky", "tough"] }),
    { hasEquippedArmor: false },
  );
  assert.equal(defense.baseArmorTarget, 5);
  assert.equal(defense.canRerollArmorOnce, true);
  assert.equal(defense.ignoreFirstWoundThisZombiePhase, true);

  const afterAttack = resolveAfterAttackHook(survivor, {
    actionType: "ranged",
    zombiesKilled: 1,
    hitsScored: 1,
  });
  assert.equal(afterAttack.grantedFreeMoveAction, true);
  assert.equal(afterAttack.freeMoveIgnoresZombiesOnExit, true);
  assert.equal(afterAttack.reaperAvailable, true);
  assert.deepEqual(afterAttack.triggeredSkills, ["hit_and_run", "reaper_ranged"]);
});

void test("characters: preservação integral dos exports em specialSkills, combatModifiers e index", () => {
  assert.equal(
    specialSkillsModule.resolveSpecialSkillAction,
    charactersIndex.resolveSpecialSkillAction,
  );
  assert.equal(combatModifiersModule.getSurvivorCombatModifiers, getSurvivorCombatModifiers);
  assert.equal(
    combatModifiersModule.getSurvivorCombatModifiers,
    charactersIndex.getSurvivorCombatModifiers,
  );
  assert.equal(
    combatModifiersModule.getSurvivorDefenseModifiers,
    charactersIndex.getSurvivorDefenseModifiers,
  );
  assert.equal(
    combatModifiersModule.resolveAfterAttackHook,
    charactersIndex.resolveAfterAttackHook,
  );
});
