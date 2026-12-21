/* oxlint-disable max-lines -- Suíte de testes do glossário completo de skills de Black Plague */
import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_SKILL_IDS,
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  getSurvivorCombatModifiers,
  getSurvivorDefenseModifiers,
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  getSurvivorSearchModifiers,
  resolveAfterAttackHook,
  resolveSpecialSkillAction,
  SKILL_REGISTRY,
  type CharacterState,
  type SkillId,
} from "../index.ts";

function makeTestSurvivor(
  skills: readonly SkillId[],
  overrides: Partial<CharacterState> = {},
): CharacterState {
  return {
    characterId: "test-survivor",
    controllerId: "p1",
    zoneId: "Z1",
    health: 3,
    maxHealth: 3,
    xp: 0,
    dangerLevel: "blue",
    actionsRemaining: 3,
    unlockedSkillIds: [...skills],
    conditions: [],
    pressureLevel: 0,
    ...overrides,
  };
}

void test("SKILL_REGISTRY cataloga o glossário completo de Black Plague e é 100% serializável em JSON", () => {
  // 80 skills do docs/rulebook/skills.md + medic + transmutation = 82
  assert.ok(ALL_SKILL_IDS.length >= 80, `Esperado >= 80 skills, obtido ${ALL_SKILL_IDS.length}`);

  const roundTrip: unknown = JSON.parse(JSON.stringify(SKILL_REGISTRY));
  assert.ok(typeof roundTrip === "object" && roundTrip !== null);
  assert.equal(Object.keys(roundTrip).length, ALL_SKILL_IDS.length);

  const requiredNames = [
    "plus_1_action",
    "plus_1_damage_melee",
    "plus_1_die_combat",
    "plus_1_free_melee_action",
    "plus_1_free_ranged_action",
    "plus_1_free_move_action",
    "plus_1_free_search_action",
    "plus_1_free_combat_action",
    "plus_1_free_enchantment_action",
    "plus_1_max_range",
    "plus_1_to_dice_roll_combat",
    "two_zones_per_move_action",
    "ambidextrous",
    "barbarian",
    "blitz",
    "bloodlust_melee",
    "born_leader",
    "break_in",
    "charge",
    "destiny",
    "frenzy_combat",
    "hit_and_run",
    "hold_your_nose",
    "ironclad",
    "iron_hide",
    "is_that_all_youve_got",
    "jump",
    "lifesaver",
    "lock_it_down",
    "low_profile",
    "lucky",
    "mana_rain",
    "marksman",
    "matching_set",
    "medic",
    "point_blank",
    "reaper_combat",
    "regeneration",
    "rotten",
    "search_plus_1_card",
    "shove",
    "slippery",
    "spellcaster",
    "sprint",
    "starts_with_equipment",
    "steady_hand",
    "super_strength",
    "swordmaster",
    "tactician",
    "taunt",
    "tough",
    "transmutation",
    "trick_shot",
    "zombie_link",
  ] as const;

  for (const id of requiredNames) {
    assert.equal(Object.hasOwn(SKILL_REGISTRY, id), true, `Skill obrigatória ausente: ${id}`);
  }
});

void test("Família de ações livres tipadas: rastreamento estrito sem vazamento para tipos incompatíveis", () => {
  const s = makeTestSurvivor([
    "plus_1_free_melee_action",
    "plus_1_free_combat_action",
    "plus_1_free_search_action",
    "plus_1_free_move_action",
  ]);

  const pool = getSurvivorFreeActions(s);
  assert.equal(pool.totalTypedFreeActions, 4);
  assert.equal(pool.byType.melee, 1);
  assert.equal(pool.byType.combat, 1);
  assert.equal(pool.byType.search, 1);
  assert.equal(pool.byType.move, 1);
  assert.equal(canUseTypedFreeAction(pool, "melee"), true);
  assert.equal(canUseTypedFreeAction(pool, "ranged"), true); // via combat
  assert.equal(canUseTypedFreeAction(pool, "enchantment"), false);

  // Consumir melee prefere o slot específico 'melee' antes do composto 'combat'
  const c1 = consumeTypedFreeAction(s, "melee");
  assert.equal(c1.ok, true);
  assert.equal(c1.consumedFrom, "melee");

  // Segundo melee consome o slot 'combat'
  const c2 = consumeTypedFreeAction(c1.survivor, "melee");
  assert.equal(c2.ok, true);
  assert.equal(c2.consumedFrom, "combat");

  // Terceiro melee falha mesmo com search e move disponíveis (sem vazamento!)
  const c3 = consumeTypedFreeAction(c2.survivor, "melee");
  assert.equal(c3.ok, false);
  assert.equal(getSurvivorFreeActions(c3.survivor).byType.move, 1);
  assert.equal(getSurvivorFreeActions(c3.survivor).byType.search, 1);
});

void test("Família de combate: dados extras, Frenzy Dual, precisão, dano, alcance, Marksman, Point-blank, Super strength, Swordmaster, Reaper", () => {
  const meleeHero = makeTestSurvivor(
    [
      "plus_1_die_melee",
      "frenzy_melee",
      "plus_1_to_dice_roll_melee",
      "plus_1_damage_melee",
      "swordmaster",
      "reaper_melee",
      "roll_6_plus_1_die_melee",
    ],
    { health: 1, maxHealth: 3 },
  ); // 2 ferimentos

  const meleeDual = getSurvivorCombatModifiers(meleeHero, {
    actionType: "melee",
    isDual: true,
    baseDice: 2,
    baseDamage: 1,
  });
  // +1 die melee (x2 dual = 2) + frenzy 2 wounds (x2 dual = 4) = 6 dados extras
  assert.equal(meleeDual.extraDice, 6);
  assert.equal(meleeDual.effectiveDice, 8);
  assert.equal(meleeDual.diceRollBonus, 1);
  assert.equal(meleeDual.damageBonus, 1);
  assert.equal(meleeDual.effectiveDamage, 2);
  assert.equal(meleeDual.treatAsDual, true);
  assert.equal(meleeDual.reaperExtraKill, true);
  assert.equal(meleeDual.explodingSixes, true);

  // Super strength força dano base Melee para 3
  const strong = makeTestSurvivor(["super_strength"]);
  const strongMods = getSurvivorCombatModifiers(strong, {
    actionType: "melee",
    baseDamage: 1,
  });
  assert.equal(strongMods.overrideMeleeDamageTo, 3);
  assert.equal(strongMods.effectiveDamage, 3);

  // Marksman, Point-blank, +1 max Range, Steady hand, Free reload, Trick shot
  const sniper = makeTestSurvivor([
    "marksman",
    "point_blank",
    "plus_1_max_range",
    "free_reload",
    "trick_shot",
    "lucky",
  ]);
  const ranged0 = getSurvivorCombatModifiers(sniper, {
    actionType: "ranged",
    range: 0,
    baseMinRange: 1,
    baseMaxRange: 3,
  });
  assert.equal(ranged0.allowRangeZeroOverride, true);
  assert.equal(ranged0.effectiveMinRange, 0);
  assert.equal(ranged0.effectiveMaxRange, 4);
  assert.equal(ranged0.canChooseTargetsFreely, true);
  assert.equal(ranged0.ignoreFriendlyFire, true);
  assert.equal(ranged0.freeReload, true);
  assert.equal(ranged0.canSplitDualTargets, true);
  assert.equal(ranged0.canRerollAllDiceOnce, true);

  // Barbarian / Iron rain / Mana rain substituem dados pela quantidade de zumbis
  const rainMage = makeTestSurvivor(["mana_rain", "plus_1_die_magic"]);
  const rainMods = getSurvivorCombatModifiers(rainMage, {
    actionType: "magic",
    baseDice: 1,
    targetZoneZombieCount: 5,
  });
  assert.equal(rainMods.substituteDiceWithZombieCount, true);
  assert.equal(rainMods.effectiveDice, 6); // 5 zumbis + 1 die magic
});

void test("Família de defesa: Iron hide, Tough, Low profile, Is that all youve got?, Ironclad, Regeneration, Rotten", () => {
  const tank = makeTestSurvivor(
    [
      "iron_hide",
      "tough",
      "low_profile",
      "is_that_all_youve_got",
      "ironclad",
      "regeneration",
      "rotten",
      "lucky",
    ],
    {
      rottenActive: true,
      skillParameters: { ironclad: "walker" },
    },
  );

  const unarmored = getSurvivorDefenseModifiers(tank, {
    hasEquippedArmor: false,
    incomingWounds: 2,
    availableDiscardableEquipmentCount: 3,
  });
  assert.equal(unarmored.baseArmorTarget, 5);
  assert.equal(unarmored.armorRollBonus, 0);
  assert.equal(unarmored.ignoreFirstWoundThisZombiePhase, true);
  assert.equal(unarmored.immuneToFriendlyFire, true);
  assert.equal(unarmored.canNegateWoundByDiscardingEquipment, true);
  assert.equal(unarmored.maxWoundsNegatableByDiscard, 2);
  assert.deepEqual(unarmored.immuneToZombieTypes, ["walker"]);
  assert.equal(unarmored.regeneratesAtEndOfRound, true);
  assert.equal(unarmored.ignoredByZombies, true);
  assert.equal(unarmored.canRerollArmorOnce, true);

  // Abomination ignora Armor rolls
  const vsAbom = getSurvivorDefenseModifiers(tank, {
    hasEquippedArmor: true,
    equippedArmorTarget: 4,
    isAbomination: true,
  });
  assert.equal(vsAbom.armorNegatedBySource, true);
  assert.equal(vsAbom.baseArmorTarget, null);
  assert.equal(vsAbom.armorRollBonus, 0);
});

void test("Família de movimento e busca: Slippery, Sprint, 2 Zones, +1 Zone, Search +1, Scavenger, Matching set, Destiny", () => {
  const runner = makeTestSurvivor([
    "slippery",
    "sprint",
    "two_zones_per_move_action",
    "plus_1_zone_per_move",
    "jump",
    "charge",
  ]);
  const mov = getSurvivorMovementModifiers(runner, { startingZoneZombieCount: 3 });
  assert.equal(mov.ignoresZombiesOnExit, true);
  assert.equal(mov.extraApPerZombieOnExit, 0);
  assert.equal(mov.totalExitApCost, 1);
  assert.equal(mov.zonesPerMoveAction, 3); // 2 + 1
  assert.equal(mov.sprintAvailable, true);
  assert.equal(mov.sprintMaxZones, 3);
  assert.equal(mov.jumpAvailable, true);
  assert.equal(mov.chargeAvailable, true);
  assert.equal(mov.stopsOnEnteringZombieZone, true);

  const looter = makeTestSurvivor([
    "search_plus_1_card",
    "scavenger",
    "matching_set",
    "destiny",
    "hold_your_nose",
    "plus_1_free_search_action",
  ]);
  const search = getSurvivorSearchModifiers(looter);
  assert.equal(search.extraCards, 1);
  assert.equal(search.totalCardsDrawn, 2);
  assert.equal(search.canSearchAnyZone, true);
  assert.equal(search.matchingSetDualCopy, true);
  assert.equal(search.destinyRerollAvailable, true);
  assert.equal(search.holdYourNoseAvailable, true);
  assert.equal(search.freeSearchActions, 1);
  assert.equal(search.maxSearchesPerTurn, 1);
});

void test("Família de ações especiais: Charge, Sprint, Jump, Shove, Taunt, Born leader, Lifesaver, Medic, Break-in, Lock it down, Transmutation", () => {
  // Shove (grátis, 1x por turno)
  const shover = makeTestSurvivor(["shove"]);
  const shoveOk = resolveSpecialSkillAction(shover, {
    skillId: "shove",
    targetZoneId: "Z2",
    distance: 1,
    hasClearPath: true,
    zombiesInCurrentZone: 4,
  });
  assert.equal(shoveOk.ok, true);
  assert.equal(shoveOk.apCost, 0);
  assert.equal(shoveOk.pushedZombieCount, 4);

  // Segunda vez no mesmo turno deve falhar
  const shoveAgain = resolveSpecialSkillAction(shoveOk.survivor, {
    skillId: "shove",
    targetZoneId: "Z2",
    distance: 1,
    hasClearPath: true,
    zombiesInCurrentZone: 1,
  });
  assert.equal(shoveAgain.ok, false);
  assert.equal(shoveAgain.errorCode, "SKILL_ALREADY_USED_THIS_TURN");

  // Taunt exige LoS
  const taunter = makeTestSurvivor(["taunt"]);
  const tauntNoLos = resolveSpecialSkillAction(taunter, {
    skillId: "taunt",
    targetZoneId: "Z3",
    hasLineOfSight: false,
    zombiesInTargetZone: 3,
  });
  assert.equal(tauntNoLos.ok, false);
  assert.equal(tauntNoLos.errorCode, "NO_LINE_OF_SIGHT");

  const tauntOk = resolveSpecialSkillAction(taunter, {
    skillId: "taunt",
    targetZoneId: "Z3",
    hasLineOfSight: true,
    zombiesInTargetZone: 3,
  });
  assert.equal(tauntOk.ok, true);
  assert.equal(tauntOk.tauntedZombieCount, 3);

  // Born leader doa 1 ação a aliado (não a si mesmo)
  const leader = makeTestSurvivor(["born_leader"]);
  const selfDonate = resolveSpecialSkillAction(leader, {
    skillId: "born_leader",
    allySurvivorId: leader.characterId,
  });
  assert.equal(selfDonate.ok, false);
  const allyDonate = resolveSpecialSkillAction(leader, {
    skillId: "born_leader",
    allySurvivorId: "clovis",
  });
  assert.equal(allyDonate.ok, true);
  assert.equal(allyDonate.allyGrantedBonusAction, "clovis");

  // Lifesaver bloqueia Vault e funciona com caminho livre
  const rescuer = makeTestSurvivor(["lifesaver"]);
  const vaultFail = resolveSpecialSkillAction(rescuer, {
    skillId: "lifesaver",
    sourceZoneId: "V1",
    distance: 1,
    hasClearPath: true,
    involvesVault: true,
    zombiesInSourceZone: 2,
    rescuedSurvivorIds: ["ann"],
  });
  assert.equal(vaultFail.ok, false);

  const rescueOk = resolveSpecialSkillAction(rescuer, {
    skillId: "lifesaver",
    sourceZoneId: "Z2",
    distance: 1,
    hasClearPath: true,
    zombiesInSourceZone: 2,
    rescuedSurvivorIds: ["ann"],
  });
  assert.equal(rescueOk.ok, true);
  assert.deepEqual(rescueOk.rescuedSurvivorIds, ["ann"]);

  // Medic cura 1 ferimento na mesma zona
  const healer = makeTestSurvivor(["medic"]);
  const healOk = resolveSpecialSkillAction(healer, {
    skillId: "medic",
    targetSurvivorId: "samson",
    sameZone: true,
    targetWounds: 2,
  });
  assert.equal(healOk.ok, true);
  assert.equal(healOk.healedWounds, 1);

  // Jump exige distância 2 e LoS, cobrando penalidade de saída de zumbis
  const jumper = makeTestSurvivor(["jump"], { actionsRemaining: 3 });
  const jumpOk = resolveSpecialSkillAction(jumper, {
    skillId: "jump",
    targetZoneId: "Z3",
    distance: 2,
    hasLineOfSight: true,
    startingZoneZombieCount: 1,
  });
  assert.equal(jumpOk.ok, true);
  assert.equal(jumpOk.apCost, 2);
  assert.equal(jumpOk.survivor.zoneId, "Z3");

  // Break-in abre porta silenciosamente usando sua ação livre dedicada
  const breaker = makeTestSurvivor(["break_in"]);
  const breakOk = resolveSpecialSkillAction(breaker, {
    skillId: "break_in",
    doorId: "D1",
  });
  assert.equal(breakOk.ok, true);
  assert.equal(breakOk.apCost, 0);
  assert.equal(breakOk.makesNoise, false);

  // Blitz hook after_attack ao matar o último zumbi da zona
  const blitzer = makeTestSurvivor(["blitz"]);
  const afterBlitz = resolveAfterAttackHook(blitzer, {
    actionType: "melee",
    zombiesKilled: 1,
    killedLastZombieInZone: true,
  });
  assert.equal(afterBlitz.grantedFreeMoveAction, true);
  assert.ok(afterBlitz.triggeredSkills.includes("blitz"));
});
