/* oxlint-disable max-lines -- suite de regressões e integração de combate Black Plague */
import test from "node:test";
import assert from "node:assert/strict";
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  COMBAT_ERROR_CODES,
  canFireWeapon,
  markWeaponsUnloaded,
  reloadAllWeaponsEndPhase,
  reloadWeapons,
  resolveArmorSave,
  resolveCombatAttack,
  type CombatZoneEnemy,
  type CombatZoneSurvivor,
  type ReloadableWeaponState,
} from "../index.ts";

function createDieSequenceRng(faces: readonly number[]): {
  rng: () => number;
  getCalls: () => number;
} {
  let index = 0;
  return {
    rng: () => {
      const face = faces[index] ?? 1;
      index++;
      return (face - 0.5) / 6;
    },
    getCalls: () => index,
  };
}

/* ============================================================================
 * TESTES DE REGRESSÃO EXPLÍCITOS
 * ============================================================================ */

void test("BP-02 Regressão: Dual Daggers (dagger + dagger) SEMPRE rola 4 dados (2 + 2)", () => {
  const dagger1 = { ...BLACK_PLAGUE_WEAPON_PROFILES["dagger"], instanceId: "dagger-a" };
  const dagger2 = { ...BLACK_PLAGUE_WEAPON_PROFILES["dagger"], instanceId: "dagger-b" };

  const { rng } = createDieSequenceRng([4, 5, 6, 4]);
  const res = resolveCombatAttack({
    attackerId: "samson",
    targetZoneId: "Z1",
    enemiesInZone: [
      { id: "w1", category: "walker" },
      { id: "w2", category: "walker" },
      { id: "w3", category: "walker" },
      { id: "w4", category: "walker" },
    ],
    weapon: dagger1,
    secondaryWeapon: dagger2,
    distance: 0,
    rng,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isDualAttack, true);
  assert.equal(res.diceRolled, 4);
  assert.equal(res.totalHits, 4);
  assert.deepEqual(res.killedEnemyIds, ["w1", "w2", "w3", "w4"]);

  // Também garante 4 dados se um chamador passar perfis de dagger com dice: 2 explícito
  const { rng: rngAlt } = createDieSequenceRng([5, 5, 5, 5]);
  const resAlt = resolveCombatAttack({
    attackerId: "samson",
    targetZoneId: "Z1",
    enemiesInZone: [{ id: "w1", category: "walker" }],
    weapon: {
      id: "d1",
      cardId: "dagger",
      name: "Dagger",
      kind: "melee",
      minRange: 0,
      maxRange: 0,
      dice: 2,
      accuracy: 4,
      damage: 1,
      dual: true,
    },
    secondaryWeapon: {
      id: "d2",
      cardId: "dagger",
      name: "Dagger",
      kind: "melee",
      minRange: 0,
      maxRange: 0,
      dice: 2,
      accuracy: 4,
      damage: 1,
      dual: true,
    },
    distance: 0,
    rng: rngAlt,
  });
  assert.equal(resAlt.diceRolled, 4);
});

void test("BP-02 Regressão: Shield + Leather Armor (5+) JAMAIS concede 4+ E reroll simultaneamente", () => {
  // Caso A: armor_with_shield_reroll -> alvo é 5+ (NÃO 4+), reroll permitido
  // Rola [4, 4] -> ambos falham em 5+! Rerola [4, 5] -> 1 falha (4), 1 sucesso (5).
  const { rng: rngArmorMode } = createDieSequenceRng([4, 4, 4, 5]);
  const armorMode = resolveArmorSave({
    wounds: 2,
    armorTarget: 5,
    shieldTarget: 4,
    hasShield: true,
    mode: "armor_with_shield_reroll",
    rng: rngArmorMode,
  });
  assert.equal(armorMode.targetUsed, 5);
  assert.equal(armorMode.rerolled, true);
  assert.equal(armorMode.woundsPrevented, 1);
  assert.equal(armorMode.woundsTaken, 1);

  // Caso B: shield_only -> alvo é 4+, mas SEM reroll (0 dados rerolados)
  const { rng: rngShieldMode, getCalls } = createDieSequenceRng([3, 3, 6, 6]);
  const shieldMode = resolveArmorSave({
    wounds: 2,
    armorTarget: 5,
    shieldTarget: 4,
    hasShield: true,
    mode: "shield_only",
    rng: rngShieldMode,
  });
  assert.equal(shieldMode.targetUsed, 4);
  assert.equal(shieldMode.rerolled, false);
  assert.equal(shieldMode.rerollRolls.length, 0);
  assert.equal(getCalls(), 2);
  assert.equal(shieldMode.woundsPrevented, 0);
  assert.equal(shieldMode.woundsTaken, 2);
});

void test("BP-02 Regressão: arma reloadRequired não pode disparar 2 vezes seguidas sem recarregar (inclusive após Trade)", () => {
  const handCrossbow = {
    ...BLACK_PLAGUE_WEAPON_PROFILES["hand-crossbow"],
    instanceId: "hc-unique-1",
  };

  let weaponStates: readonly ReloadableWeaponState[] = [
    {
      instanceId: "hc-unique-1",
      cardId: "hand-crossbow",
      reloadRequired: true,
      unloaded: false,
      dual: true,
      ownerSurvivorId: "nelly",
    },
  ];

  // 1º disparo sucede e marca arma como unloaded
  const { rng: rng1 } = createDieSequenceRng([4, 5]);
  const firstShot = resolveCombatAttack({
    attackerId: "nelly",
    targetZoneId: "Z2",
    enemiesInZone: [{ id: "w1", category: "walker" }],
    weapon: handCrossbow,
    weaponUnloaded: weaponStates[0].unloaded,
    distance: 1,
    hasLineOfSight: true,
    rng: rng1,
  });
  assert.equal(firstShot.ok, true);
  assert.equal(firstShot.unloaded, true);

  weaponStates = markWeaponsUnloaded(weaponStates, firstShot.unloadedWeaponIds);
  assert.equal(canFireWeapon(weaponStates[0]), false);

  // Mesmo após transferir (Trade) para outro sobrevivente, continua unloaded!
  const tradedWeaponState: ReloadableWeaponState = {
    ...weaponStates[0],
    ownerSurvivorId: "silas",
  };
  assert.equal(canFireWeapon(tradedWeaponState), false);

  // 2º disparo sem recarregar é bloqueado com 0 chamadas ao RNG
  const { rng: rng2, getCalls } = createDieSequenceRng([6, 6]);
  const secondShot = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z2",
    enemiesInZone: [{ id: "w2", category: "walker" }],
    weapon: handCrossbow,
    weaponUnloaded: tradedWeaponState.unloaded,
    distance: 1,
    hasLineOfSight: true,
    rng: rng2,
  });
  assert.equal(secondShot.ok, false);
  assert.equal(secondShot.errorCode, COMBAT_ERROR_CODES.WEAPON_UNLOADED);
  assert.equal(getCalls(), 0);
});

/* ============================================================================
 * TESTE DE INTEGRAÇÃO COMPLETO
 * ============================================================================ */

void test("BP-02 Integração: Plenty of Bolts + Dual Hand Crossbow em zona mista (Walker + Fatty + Abomination + 2 Sobreviventes), Friendly Fire + Armor Save, unloaded, reload e End Phase", () => {
  const hcLeft = {
    ...BLACK_PLAGUE_WEAPON_PROFILES["hand-crossbow"],
    instanceId: "hc-left",
  };
  const hcRight = {
    ...BLACK_PLAGUE_WEAPON_PROFILES["hand-crossbow"],
    instanceId: "hc-right",
  };

  let weaponStates: readonly ReloadableWeaponState[] = [
    {
      instanceId: "hc-left",
      cardId: "hand-crossbow",
      reloadRequired: true,
      unloaded: false,
      dual: true,
      ownerSurvivorId: "nelly",
    },
    {
      instanceId: "hc-right",
      cardId: "hand-crossbow",
      reloadRequired: true,
      unloaded: false,
      dual: true,
      ownerSurvivorId: "nelly",
    },
  ];

  const enemiesInZone: CombatZoneEnemy[] = [
    { id: "abom-1", category: "abomination" },
    { id: "fatty-1", category: "fatty" },
    { id: "walker-1", category: "walker" },
  ];

  const survivorsInZone: CombatZoneSurvivor[] = [
    {
      id: "clovis",
      armorTarget: 5, // Leather Armor 5+
      shieldTarget: 4,
      hasShield: true,
      armorSaveMode: "armor_with_shield_reroll",
    },
    {
      id: "baldric",
      armorTarget: null,
      hasShield: false,
    },
  ];

  // Sequência determinística de dados:
  // 1) Ataque Dual Hand Crossbow (4 dados, 3+): [4, 2, 1, 5] -> 2 hits (4, 5), 2 misses (2, 1)
  // 2) Plenty of Bolts reroll dos 2 misses: [3, 1] -> +1 hit (3), 1 miss restante (1)
  //    Total: 3 hits, 1 miss (Friendly Fire vai para Clovis)
  // 3) Armor Save do Clovis (Leather 5+ com Shield reroll): inicial [4] (falha em 5+), reroll [5] (salva!)
  const { rng } = createDieSequenceRng([4, 2, 1, 5, 3, 1, 4, 5]);

  const shot1 = resolveCombatAttack({
    attackerId: "nelly",
    targetZoneId: "Z2",
    enemiesInZone,
    survivorsInZone,
    weapon: hcLeft,
    secondaryWeapon: hcRight,
    distance: 1,
    hasLineOfSight: true,
    fattyAbominationTieBreak: "fatty",
    friendlyFireTargetOrder: ["clovis", "baldric"],
    ammoRerollAvailable: true,
    weaponUnloaded: weaponStates[0].unloaded,
    secondaryWeaponUnloaded: weaponStates[1].unloaded,
    resolveFriendlyFireArmorSaves: true,
    rng,
  });

  // Verifica ataque + reroll + prioridade + desperdício no Fatty
  assert.equal(shot1.ok, true);
  assert.equal(shot1.isDualAttack, true);
  assert.equal(shot1.diceRolled, 4);
  assert.deepEqual(shot1.initialRolls, [4, 2, 1, 5]);
  assert.equal(shot1.ammoRerollUsed, true);
  assert.deepEqual(shot1.ammoRerollRolls, [3, 1]);
  assert.equal(shot1.totalHits, 3);
  assert.equal(shot1.totalMisses, 1);
  // Hit 1 mata walker-1; Hits 2 e 3 batem no fatty-1 (Dmg 1 < 2 -> desperdiçados)
  assert.deepEqual(shot1.killedEnemyIds, ["walker-1"]);
  assert.deepEqual(shot1.survivingEnemyIds, ["fatty-1", "abom-1"]);
  assert.equal(shot1.xpGained, 1);
  assert.equal(shot1.noiseGenerated, false);

  // Verifica Friendly Fire + Armor Save integrado do Clovis (Leather 5+ com Shield reroll)
  assert.equal(shot1.friendlyFire.length, 1);
  assert.equal(shot1.friendlyFire[0]?.survivorId, "clovis");
  assert.equal(shot1.friendlyFire[0]?.wounds, 1);
  assert.equal(shot1.friendlyFire[0]?.armorSave?.targetUsed, 5);
  assert.equal(shot1.friendlyFire[0]?.armorSave?.rerolled, true);
  assert.equal(shot1.friendlyFire[0]?.armorSave?.woundsPrevented, 1);
  assert.equal(shot1.friendlyFire[0]?.armorSave?.woundsTaken, 0);

  // Verifica que ambas as Hand Crossbows ficaram descarregadas
  assert.equal(shot1.unloaded, true);
  assert.deepEqual(shot1.unloadedWeaponIds, ["hc-left", "hc-right"]);
  weaponStates = markWeaponsUnloaded(weaponStates, shot1.unloadedWeaponIds);
  assert.equal(canFireWeapon(weaponStates[0]), false);
  assert.equal(canFireWeapon(weaponStates[1]), false);

  // Tentativa imediata de atirar novamente falha sem consumir RNG
  const { rng: rngBlocked, getCalls: blockedCalls } = createDieSequenceRng([6, 6, 6, 6]);
  const blockedShot = resolveCombatAttack({
    attackerId: "nelly",
    targetZoneId: "Z2",
    enemiesInZone: [{ id: "fatty-1", category: "fatty" }],
    weapon: hcLeft,
    secondaryWeapon: hcRight,
    weaponUnloaded: weaponStates[0].unloaded,
    secondaryWeaponUnloaded: weaponStates[1].unloaded,
    distance: 1,
    hasLineOfSight: true,
    rng: rngBlocked,
  });
  assert.equal(blockedShot.ok, false);
  assert.equal(blockedShot.errorCode, COMBAT_ERROR_CODES.WEAPON_UNLOADED);
  assert.equal(blockedCalls(), 0);

  // Recarga dupla em 1 AP
  const reloaded = reloadWeapons(weaponStates, ["hc-left", "hc-right"]);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.actionCost, 1);
  weaponStates = reloaded.weapons;
  assert.equal(canFireWeapon(weaponStates[0]), true);
  assert.equal(canFireWeapon(weaponStates[1]), true);

  // Novo disparo agora sucede e descarrega novamente
  const { rng: rngShot2 } = createDieSequenceRng([6, 6, 6, 6]);
  const shot2 = resolveCombatAttack({
    attackerId: "nelly",
    targetZoneId: "Z2",
    enemiesInZone: [{ id: "w-extra", category: "walker" }],
    weapon: hcLeft,
    secondaryWeapon: hcRight,
    weaponUnloaded: weaponStates[0].unloaded,
    secondaryWeaponUnloaded: weaponStates[1].unloaded,
    distance: 1,
    hasLineOfSight: true,
    rng: rngShot2,
  });
  assert.equal(shot2.ok, true);
  assert.equal(shot2.unloaded, true);
  weaponStates = markWeaponsUnloaded(weaponStates, shot2.unloadedWeaponIds);

  // End Phase recarrega ambas gratuitamente
  const endPhase = reloadAllWeaponsEndPhase(weaponStates);
  assert.deepEqual(endPhase.reloadedWeaponIds, ["hc-left", "hc-right"]);
  assert.equal(
    endPhase.weapons.every((w) => !w.unloaded),
    true,
  );
});
