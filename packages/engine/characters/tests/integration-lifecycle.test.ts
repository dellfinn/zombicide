import test from "node:test";
import assert from "node:assert/strict";
import {
  awardSurvivorXp,
  consumeTypedFreeAction,
  createSurvivorState,
  getSurvivorCombatModifiers,
  getSurvivorDefenseModifiers,
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  resolveAfterAttackHook,
  selectTierSkill,
  startSurvivorTurn,
} from "../index.ts";

void test("Integração: ciclo completo de evolução de Nelly de 0 XP até 45 XP com ações livres tipadas e modificadores acumulados", () => {
  // 1. Setup inicial em Blue (0 XP): 3 AP genéricos + 1 Free Move Action tipada
  let nelly = createSurvivorState("nelly", { controllerId: "p1", zoneId: "Z1" });
  assert.equal(nelly.dangerLevel, "blue");
  assert.equal(nelly.actionsRemaining, 3);
  assert.equal(getSurvivorFreeActions(nelly).byType.move, 1);

  // Ação livre de movimento NÃO pode ser usada para melee
  assert.equal(consumeTypedFreeAction(nelly, "melee").ok, false);
  // Mas pode ser usada para move sem gastar AP genérico
  const afterFreeMove = consumeTypedFreeAction(nelly, "move");
  assert.equal(afterFreeMove.ok, true);
  nelly = afterFreeMove.survivor;
  assert.equal(nelly.actionsRemaining, 3);
  assert.equal(getSurvivorFreeActions(nelly).byType.move, 0);

  // 2. No meio do turno, mata 7 zumbis (0 -> 7 XP): cruza Blue -> Yellow e ganha +1 AP IMEDIATO
  const toYellow = awardSurvivorXp(nelly, 7);
  assert.equal(toYellow.newDangerLevel, "yellow");
  assert.equal(toYellow.immediateBonusActions, 1);
  nelly = toYellow.survivor;
  assert.equal(nelly.actionsRemaining, 4); // 3 restantes + 1 imediato do Yellow!

  // 3. Novo turno em Yellow: 4 AP genéricos + 1 Free Move Action renovada
  nelly = startSurvivorTurn(nelly);
  assert.equal(nelly.actionsRemaining, 4);
  assert.equal(getSurvivorFreeActions(nelly).byType.move, 1);

  // 4. Evolui de 7 -> 19 XP (Orange): abre escolha 1-de-2 (Bloodlust: Melee ou Slippery)
  const toOrange = awardSurvivorXp(nelly, 12);
  assert.equal(toOrange.newDangerLevel, "orange");
  assert.equal(toOrange.pendingSkillChoices.length, 1);
  nelly = toOrange.survivor;

  // Escolhe Slippery no Orange
  const pickOrange = selectTierSkill(nelly, "orange", "slippery");
  assert.equal(pickOrange.ok, true);
  if (!pickOrange.ok) return;
  nelly = pickOrange.survivor;

  // Verifica movimento com Slippery: sair de zona com 3 zumbis custa apenas 1 AP
  const movMods = getSurvivorMovementModifiers(nelly, { startingZoneZombieCount: 3 });
  assert.equal(movMods.ignoresZombiesOnExit, true);
  assert.equal(movMods.totalExitApCost, 1);

  // 5. Evolui de 19 -> 45 XP (Red): abre escolha 1-de-3 (+1 free Combat, +1 to dice roll Combat, Hit & run)
  const toRed = awardSurvivorXp(nelly, 26);
  assert.equal(toRed.newXp, 45);
  assert.equal(toRed.newDangerLevel, "red");
  assert.equal(toRed.pendingSkillChoices.length, 1);
  assert.equal(toRed.pendingSkillChoices[0].options.length, 3);
  nelly = toRed.survivor;

  // Escolhe Hit & run no Red
  const pickRed = selectTierSkill(nelly, "red", "hit_and_run");
  assert.equal(pickRed.ok, true);
  if (!pickRed.ok) return;
  nelly = pickRed.survivor;
  assert.equal(pickRed.remainingPendingChoices.length, 0);

  // 6. Dispara abate no Red -> Hit & run concede movimento livre imediato
  const afterAttack = resolveAfterAttackHook(nelly, {
    actionType: "melee",
    zombiesKilled: 2,
  });
  assert.equal(afterAttack.grantedFreeMoveAction, true);
  assert.equal(afterAttack.freeMoveIgnoresZombiesOnExit, true);
  nelly = afterAttack.survivor;

  // 7. Estado final é 100% determinístico e serializável em JSON
  const serialized: unknown = JSON.parse(JSON.stringify(nelly));
  assert.deepEqual(serialized, nelly);
});

void test("Integração: ciclo completo de Samson (0 -> 45 XP) combinando defesa Iron Hide + combate acumulado (+1 die + +1 Damage Melee)", () => {
  let samson = createSurvivorState("samson", { controllerId: "p2", zoneId: "Z2" });

  // Salto 0 -> 20 XP: ganha Yellow imediato + abre Orange
  const jumpOrange = awardSurvivorXp(samson, 20);
  assert.equal(jumpOrange.immediateBonusActions, 1);
  assert.equal(jumpOrange.survivor.actionsRemaining, 4);
  samson = jumpOrange.survivor;

  const pickOrange = selectTierSkill(samson, "orange", "plus_1_die_combat");
  assert.equal(pickOrange.ok, true);
  if (!pickOrange.ok) return;
  samson = pickOrange.survivor;

  // Sobe para 45 XP (Red) e escolhe +1 Damage: Melee
  samson = awardSurvivorXp(samson, 25).survivor;
  const pickRed = selectTierSkill(samson, "red", "plus_1_damage_melee");
  assert.equal(pickRed.ok, true);
  if (!pickRed.ok) return;
  samson = pickRed.survivor;

  // Modificadores acumulados: defesa Iron Hide + combate (+1 die e +1 damage melee)
  const defArmored = getSurvivorDefenseModifiers(samson, {
    hasEquippedArmor: true,
    equippedArmorTarget: 4,
  });
  assert.equal(defArmored.baseArmorTarget, 4);
  assert.equal(defArmored.armorRollBonus, 1);

  const combat = getSurvivorCombatModifiers(samson, {
    actionType: "melee",
    baseDice: 1,
    baseDamage: 2,
  });
  assert.equal(combat.extraDice, 1);
  assert.equal(combat.effectiveDice, 2);
  assert.equal(combat.damageBonus, 1);
  assert.equal(combat.effectiveDamage, 3);
});
