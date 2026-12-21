import test from "node:test";
import assert from "node:assert/strict";
import {
  awardSurvivorXp,
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  CORE_SURVIVOR_DEFINITIONS,
  createSurvivorState,
  getSurvivorCombatModifiers,
  getSurvivorDefenseModifiers,
  getSurvivorFreeActions,
  resolveAfterAttackHook,
  resolveSpecialSkillAction,
  selectTierSkill,
  SKILL_REGISTRY,
} from "../index.ts";

void test("Regressão #1: Baldric Spellcaster concede ação livre tipada de magia/encantamento (NÃO bonus_dice)", () => {
  const baldric = createSurvivorState("baldric", { controllerId: "p1", zoneId: "Z1" });

  // Metadados e efeito NÃO são bonus_dice
  assert.notEqual(SKILL_REGISTRY.spellcaster.effect.kind, "bonus_dice");
  assert.equal(SKILL_REGISTRY.spellcaster.category, "free_action");
  assert.equal(SKILL_REGISTRY.spellcaster.typedFreeAction, "magic");

  // Combate mágico em Blue NÃO recebe dado extra de Spellcaster
  const combatMods = getSurvivorCombatModifiers(baldric, {
    actionType: "magic",
    baseDice: 1,
  });
  assert.equal(combatMods.extraDice, 0);
  assert.equal(combatMods.effectiveDice, 1);

  // Ação livre tipada aceita magic e enchantment, mas recusa melee e move
  const pool = getSurvivorFreeActions(baldric);
  assert.equal(pool.byType.magic, 1);
  assert.equal(canUseTypedFreeAction(pool, "magic"), true);
  assert.equal(canUseTypedFreeAction(pool, "enchantment"), true);
  assert.equal(canUseTypedFreeAction(pool, "melee"), false);
  assert.equal(canUseTypedFreeAction(pool, "move"), false);

  // Consumir como enchantment funciona sem tocar nos 3 AP genéricos
  const used = consumeTypedFreeAction(baldric, "enchantment");
  assert.equal(used.ok, true);
  assert.equal(used.survivor.actionsRemaining, 3);
  assert.equal(getSurvivorFreeActions(used.survivor).byType.magic, 0);
});

void test("Regressão #2: Ann Bloodlust: Melee resolve movimento até 2 zonas + ataque Melee livre (NÃO bonus_dice)", () => {
  const ann = createSurvivorState("ann", { controllerId: "p1", zoneId: "Z1" });

  assert.notEqual(SKILL_REGISTRY.bloodlust_melee.effect.kind, "bonus_dice");
  assert.equal(SKILL_REGISTRY.bloodlust_melee.category, "special_action");

  // Não concede bonus_dice passivo
  const combatMods = getSurvivorCombatModifiers(ann, {
    actionType: "melee",
    baseDice: 1,
  });
  assert.equal(combatMods.extraDice, 0);

  // Recusa destino sem zumbis ou distância > 2
  const noZombie = resolveSpecialSkillAction(ann, {
    skillId: "bloodlust_melee",
    targetZoneId: "Z3",
    distance: 2,
    targetZoneZombieCount: 0,
  });
  assert.equal(noZombie.ok, false);
  assert.equal(noZombie.errorCode, "TARGET_ZONE_HAS_NO_ZOMBIES");

  // Sucesso: gasta 1 AP, move até 2 zonas e credita 1 Free Melee Action
  const ok = resolveSpecialSkillAction(ann, {
    skillId: "bloodlust_melee",
    targetZoneId: "Z3",
    distance: 2,
    targetZoneZombieCount: 2,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.apCost, 1);
  assert.equal(ok.movedToZoneId, "Z3");
  assert.equal(ok.grantedFreeAction, "melee");
  assert.equal(ok.survivor.zoneId, "Z3");
  assert.equal(ok.survivor.actionsRemaining, 2);
  assert.equal(getSurvivorFreeActions(ok.survivor).byType.melee, 1);
});

void test("Regressão #3: Samson Iron Hide retorna baseArmorTarget: 5 sem armadura e armorRollBonus: 1 com armadura (NÃO damage_reduction: 1)", () => {
  const samson = createSurvivorState("samson", { controllerId: "p1", zoneId: "Z1" });

  assert.notEqual(SKILL_REGISTRY.iron_hide.effect.kind, "damage_reduction");
  assert.equal(SKILL_REGISTRY.iron_hide.effect.kind, "armor_roll");

  // Sem armadura -> Armor roll 5+
  const unarmored = getSurvivorDefenseModifiers(samson, { hasEquippedArmor: false });
  assert.equal(unarmored.baseArmorTarget, 5);
  assert.equal(unarmored.armorRollBonus, 0);

  // Com armadura (ex.: Chainmail 4+) -> +1 em cada dado de Armor roll
  const armored = getSurvivorDefenseModifiers(samson, {
    hasEquippedArmor: true,
    equippedArmorTarget: 4,
  });
  assert.equal(armored.baseArmorTarget, 4);
  assert.equal(armored.armorRollBonus, 1);
});

void test("Regressão #4: Samson +1 Damage: Melee modifica damage (NÃO accuracy) e permite abater Abomination com Hammer", () => {
  const samsonRedBase = createSurvivorState("samson", {
    controllerId: "p1",
    zoneId: "Z1",
    xp: 43,
  });
  const picked = selectTierSkill(samsonRedBase, "red", "plus_1_damage_melee");
  assert.equal(picked.ok, true);
  if (!picked.ok) return;

  assert.equal(SKILL_REGISTRY.plus_1_damage_melee.effect.kind, "damage_modifier");
  assert.notEqual(SKILL_REGISTRY.plus_1_damage_melee.effect.kind, "accuracy_modifier");

  // Hammer (Damage 2) + Samson (+1 Damage: Melee) = Damage 3 (mata Abomination!)
  const meleeMods = getSurvivorCombatModifiers(picked.survivor, {
    actionType: "melee",
    baseDamage: 2,
  });
  assert.equal(meleeMods.damageBonus, 1);
  assert.equal(meleeMods.effectiveDamage, 3);
  assert.equal(meleeMods.diceRollBonus, 0); // NÃO altera precisão!

  // Não se aplica a ataques à distância
  const rangedMods = getSurvivorCombatModifiers(picked.survivor, {
    actionType: "ranged",
    baseDamage: 1,
  });
  assert.equal(rangedMods.damageBonus, 0);
});

void test("Regressão #5: Nelly Hit & Run dispara movimento livre imediato após abate ignorando zumbis na saída", () => {
  const nelly43 = awardSurvivorXp(
    createSurvivorState("nelly", { controllerId: "p1", zoneId: "Z1" }),
    43,
  ).survivor;
  const picked = selectTierSkill(nelly43, "red", "hit_and_run");
  assert.equal(picked.ok, true);
  if (!picked.ok) return;

  // Sem abate -> não dispara Hit & run
  const noKill = resolveAfterAttackHook(picked.survivor, {
    actionType: "melee",
    zombiesKilled: 0,
  });
  assert.equal(noKill.grantedFreeMoveAction, false);
  assert.equal(noKill.triggeredSkills.length, 0);

  // Com >= 1 abate -> dispara movimento livre imediato ignorando zumbis na saída
  const withKill = resolveAfterAttackHook(picked.survivor, {
    actionType: "melee",
    zombiesKilled: 1,
  });
  assert.equal(withKill.grantedFreeMoveAction, true);
  assert.equal(withKill.freeMoveIgnoresZombiesOnExit, true);
  assert.ok(withKill.triggeredSkills.includes("hit_and_run"));
  assert.equal(withKill.survivor.pendingHitAndRunMoves, 1);
});

void test("Regressão #6: ações livres tipadas não são colapsadas em AP genérico em nenhum dos 6 sobreviventes core", () => {
  for (const id of ["ann", "baldric", "clovis", "nelly", "samson", "silas"] as const) {
    const state = createSurvivorState(id, { controllerId: "p1", zoneId: "Z1" });
    // Todos começam em Blue com exatamente 3 AP genéricos (nunca 4 por causa de free action tipada)
    assert.equal(state.actionsRemaining, 3, `${id} deve iniciar com 3 AP genéricos em Blue`);
    const def = CORE_SURVIVOR_DEFINITIONS[id];
    assert.equal(def.skillTree?.orange.length, 2);
    assert.equal(def.skillTree?.red.length, 3);
  }
});
