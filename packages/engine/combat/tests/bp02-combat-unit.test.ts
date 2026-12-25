/* oxlint-disable max-lines -- suite unitária abrangente do combate Black Plague */
import test from "node:test";
import assert from "node:assert/strict";
import { createGraph } from "../../navigation/index.ts";
import { createSimpleMapInput } from "../../navigation/fixtures/simple-map.ts";
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  COMBAT_ERROR_CODES,
  calculateAttackDice,
  canFireWeapon,
  castEnchantment,
  markWeaponsUnloaded,
  placeDragonBileToken,
  reloadAllWeaponsEndPhase,
  reloadWeapons,
  resolveArmorSave,
  resolveCombatAttack,
  resolveDragonFireIgnition,
  type CombatZoneEnemy,
  type CombatZoneSurvivor,
  type DragonBileToken,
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
 * 1. Prioridade de Alvos (Ranged/Magic vs Melee) & Dano Insuficiente
 * ============================================================================ */

void test("BP-02 Unit: prioridade Ranged/Magic segue Walker -> Fatty/Abomination (tie-break) -> Runner -> Necromancer", () => {
  const mixedEnemies: CombatZoneEnemy[] = [
    { id: "necro-1", category: "necromancer" },
    { id: "runner-1", category: "runner" },
    { id: "abom-1", category: "abomination" },
    { id: "fatty-1", category: "fatty" },
    { id: "walker-1", category: "walker" },
  ];

  // Arma mágica Dmg 3 (ex.: habilidade/efeito com +2 dmg) acertando 4 de 4 dados
  const { rng: rngFattyFirst } = createDieSequenceRng([6, 6, 6, 6]);
  const resFattyFirst = resolveCombatAttack({
    attackerId: "baldric",
    targetZoneId: "Z2",
    enemiesInZone: mixedEnemies,
    weapon: {
      ...BLACK_PLAGUE_WEAPON_PROFILES["fireball"],
      dice: 4,
      damage: 3,
    },
    distance: 1,
    hasLineOfSight: true,
    fattyAbominationTieBreak: "fatty",
    rng: rngFattyFirst,
  });

  assert.equal(resFattyFirst.ok, true);
  assert.deepEqual(resFattyFirst.killedEnemyIds, ["walker-1", "fatty-1", "abom-1", "runner-1"]);
  assert.deepEqual(resFattyFirst.survivingEnemyIds, ["necro-1"]);
  assert.equal(resFattyFirst.xpGained, 1 + 1 + 5 + 1);
  assert.equal(resFattyFirst.noiseGenerated, true);

  // Mesmo cenário com tie-break escolhendo Abomination antes de Fatty (2 acertos)
  const { rng: rngAbomFirst } = createDieSequenceRng([6, 6]);
  const resAbomFirst = resolveCombatAttack({
    attackerId: "baldric",
    targetZoneId: "Z2",
    enemiesInZone: mixedEnemies,
    weapon: {
      ...BLACK_PLAGUE_WEAPON_PROFILES["fireball"],
      dice: 2,
      damage: 3,
    },
    distance: 1,
    hasLineOfSight: true,
    fattyAbominationTieBreak: "abomination",
    rng: rngAbomFirst,
  });

  assert.equal(resAbomFirst.ok, true);
  assert.deepEqual(resAbomFirst.killedEnemyIds, ["walker-1", "abom-1"]);
  assert.equal(resAbomFirst.xpGained, 6);
});

void test("BP-02 Unit: acertos com dano insuficiente em Fatty/Abomination são desperdiçados sem acumular dano", () => {
  const enemies: CombatZoneEnemy[] = [
    { id: "walker-1", category: "walker" },
    { id: "fatty-1", category: "fatty" },
    { id: "runner-1", category: "runner" },
  ];

  // 3 acertos com Dmg 1: mata walker-1, os outros 2 acertos batem no fatty-1 e são desperdiçados (não atingem runner-1)
  const { rng } = createDieSequenceRng([5, 5, 5]);
  const res = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z2",
    enemiesInZone: enemies,
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["repeating-crossbow"], // 3 dice, 5+, dmg 1
    distance: 1,
    hasLineOfSight: true,
    rng,
  });

  assert.equal(res.ok, true);
  assert.equal(res.totalHits, 3);
  assert.deepEqual(res.killedEnemyIds, ["walker-1"]);
  assert.deepEqual(res.survivingEnemyIds, ["fatty-1", "runner-1"]);
  assert.equal(res.hitsApplied[1]?.enemyId, "fatty-1");
  assert.equal(res.hitsApplied[1]?.wasted, true);
  assert.equal(res.hitsApplied[2]?.enemyId, "fatty-1");
  assert.equal(res.hitsApplied[2]?.wasted, true);

  // Dmg 2 em Abomination (exige Dmg 3) também é desperdiçado mesmo com 2 acertos
  const { rng: rngAbom } = createDieSequenceRng([6, 6]);
  const resAbom = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z2",
    enemiesInZone: [{ id: "abom-1", category: "abomination" }],
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["crossbow"], // 2 dice, 4+, dmg 2
    distance: 1,
    hasLineOfSight: true,
    rng: rngAbom,
  });

  assert.equal(resAbom.ok, true);
  assert.deepEqual(resAbom.killedEnemyIds, []);
  assert.deepEqual(resAbom.survivingEnemyIds, ["abom-1"]);
  assert.equal(
    resAbom.hitsApplied.every((hit) => hit.wasted),
    true,
  );
});

void test("BP-02 Unit: Melee permite escolha livre de alvos via preferredTargetIds e nunca causa Friendly Fire", () => {
  const enemies: CombatZoneEnemy[] = [
    { id: "walker-1", category: "walker" },
    { id: "fatty-1", category: "fatty" },
    { id: "necro-1", category: "necromancer" },
    { id: "runner-1", category: "runner" },
  ];
  const survivors: CombatZoneSurvivor[] = [{ id: "samson" }, { id: "clovis", armorTarget: 4 }];

  // Sword: 2 dice, 4+, Dmg 1 -> 1 acerto e 1 erro
  const { rng } = createDieSequenceRng([5, 1]);
  const res = resolveCombatAttack({
    attackerId: "samson",
    targetZoneId: "Z1",
    enemiesInZone: enemies,
    survivorsInZone: survivors,
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["sword"],
    preferredTargetIds: ["necro-1", "runner-1"],
    distance: 0,
    rng,
  });

  assert.equal(res.ok, true);
  assert.equal(res.attackKind, "melee");
  assert.equal(res.totalHits, 1);
  assert.equal(res.totalMisses, 1);
  assert.deepEqual(res.killedEnemyIds, ["necro-1"]);
  assert.deepEqual(res.friendlyFire, []);
});

void test("BP-02 Unit: Melee com múltiplos acertos e Dano 1 não trava em Fatty e elimina os zumbis matáveis da zona", () => {
  const enemies: CombatZoneEnemy[] = [
    { id: "fatty-1", category: "fatty" },
    { id: "walker-1", category: "walker" },
    { id: "runner-1", category: "runner" },
  ];

  // Sword (2 dados, 4+, Dano 1) + bônus de 1 dado (3 dados total) -> 3 acertos:
  // Deve eliminar walker-1 e runner-1 (1 por acerto) e desperdiçar apenas o 3º acerto no fatty-1
  const { rng } = createDieSequenceRng([5, 6, 4]);
  const res = resolveCombatAttack({
    attackerId: "clovis",
    targetZoneId: "Z1",
    enemiesInZone: enemies,
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["sword"],
    diceBonus: 1,
    preferredTargetIds: ["fatty-1"],
    distance: 0,
    rng,
  });

  assert.equal(res.ok, true);
  assert.equal(res.totalHits, 3);
  assert.deepEqual(res.killedEnemyIds, ["walker-1", "runner-1"]);
  assert.deepEqual(res.survivingEnemyIds, ["fatty-1"]);
  assert.equal(res.xpGained, 2);
  assert.equal(res.hitsApplied[2]?.enemyId, "fatty-1");
  assert.equal(res.hitsApplied[2]?.wasted, true);
});

/* ============================================================================
 * 2. Friendly Fire & Reroll de Munição
 * ============================================================================ */

void test("BP-02 Unit: Friendly Fire em Ranged/Magic aloca misses nos sobreviventes conforme friendlyFireTargetOrder (sem acertar atacante)", () => {
  const enemies: CombatZoneEnemy[] = [{ id: "walker-1", category: "walker" }];
  const survivors: CombatZoneSurvivor[] = [
    { id: "silas" }, // atacante na mesma zona (Range 0)
    { id: "clovis", armorTarget: 4 },
    { id: "ann", armorTarget: 5 },
  ];

  // Repeating Crossbow: 3 dice, 5+ -> 1 acerto (5), 2 misses (2, 3)
  const { rng } = createDieSequenceRng([5, 2, 3]);
  const res = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z1",
    enemiesInZone: enemies,
    survivorsInZone: survivors,
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["repeating-crossbow"],
    distance: 0,
    hasLineOfSight: true,
    friendlyFireTargetOrder: ["clovis", "ann"],
    rng,
  });

  assert.equal(res.ok, true);
  assert.equal(res.totalHits, 1);
  assert.equal(res.totalMisses, 2);
  assert.equal(res.friendlyFire.length, 2);
  assert.equal(res.friendlyFire[0]?.survivorId, "clovis");
  assert.equal(res.friendlyFire[0]?.wounds, 1);
  assert.equal(res.friendlyFire[1]?.survivorId, "ann");
  assert.equal(res.friendlyFire[1]?.wounds, 1);
  // Atacante nunca é acertado
  assert.equal(
    res.friendlyFire.some((ff) => ff.survivorId === "silas"),
    false,
  );
});

void test("BP-02 Unit: Plenty of Arrows / Plenty of Bolts rerola erros ANTES do Friendly Fire", () => {
  const enemies: CombatZoneEnemy[] = [
    { id: "walker-1", category: "walker" },
    { id: "walker-2", category: "walker" },
  ];
  const survivors: CombatZoneSurvivor[] = [{ id: "clovis" }];

  // Crossbow: 2 dice, 4+ -> rolagem inicial [2, 1] (2 misses), reroll [5, 4] (2 acertos!)
  const { rng } = createDieSequenceRng([2, 1, 5, 4]);
  const res = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z2",
    enemiesInZone: enemies,
    survivorsInZone: survivors,
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["crossbow"],
    distance: 1,
    hasLineOfSight: true,
    ammoRerollAvailable: true,
    rng,
  });

  assert.equal(res.ok, true);
  assert.equal(res.ammoRerollUsed, true);
  assert.deepEqual(res.initialRolls, [2, 1]);
  assert.deepEqual(res.ammoRerollRolls, [5, 4]);
  assert.equal(res.totalHits, 2);
  assert.equal(res.totalMisses, 0);
  assert.deepEqual(res.killedEnemyIds, ["walker-1", "walker-2"]);
  // Como ambos os erros foram corrigidos no reroll, ZERO Friendly Fire!
  assert.deepEqual(res.friendlyFire, []);
});

/* ============================================================================
 * 3. Dual Weapons, Recarga e Orcish Crossbow
 * ============================================================================ */

void test("BP-02 Unit: Dual Daggers soma 4 dados e Dual Hand Crossbow dispara 4 dados e recarrega ambas em 1 AP", () => {
  const daggerA = { ...BLACK_PLAGUE_WEAPON_PROFILES["dagger"], instanceId: "dagger-1" };
  const daggerB = { ...BLACK_PLAGUE_WEAPON_PROFILES["dagger"], instanceId: "dagger-2" };

  assert.deepEqual(calculateAttackDice(daggerA, daggerB), {
    dice: 4,
    isDualAttack: true,
  });

  const hcA = { ...BLACK_PLAGUE_WEAPON_PROFILES["hand-crossbow"], instanceId: "hc-1" };
  const hcB = { ...BLACK_PLAGUE_WEAPON_PROFILES["hand-crossbow"], instanceId: "hc-2" };
  const { rng } = createDieSequenceRng([3, 4, 5, 6]);

  const attack = resolveCombatAttack({
    attackerId: "nelly",
    targetZoneId: "Z2",
    enemiesInZone: [
      { id: "w1", category: "walker" },
      { id: "w2", category: "walker" },
    ],
    weapon: hcA,
    secondaryWeapon: hcB,
    distance: 1,
    hasLineOfSight: true,
    rng,
  });

  assert.equal(attack.ok, true);
  assert.equal(attack.isDualAttack, true);
  assert.equal(attack.diceRolled, 4);
  assert.equal(attack.unloaded, true);
  assert.deepEqual(attack.unloadedWeaponIds, ["hc-1", "hc-2"]);

  // Estado de recarga: ambas ficam descarregadas e são recarregadas em 1 única ação
  let weapons: readonly ReloadableWeaponState[] = [
    {
      instanceId: "hc-1",
      cardId: "hand-crossbow",
      reloadRequired: true,
      unloaded: false,
      dual: true,
      ownerSurvivorId: "nelly",
    },
    {
      instanceId: "hc-2",
      cardId: "hand-crossbow",
      reloadRequired: true,
      unloaded: false,
      dual: true,
      ownerSurvivorId: "nelly",
    },
  ];
  weapons = markWeaponsUnloaded(weapons, attack.unloadedWeaponIds);
  assert.equal(canFireWeapon(weapons[0]), false);
  assert.equal(canFireWeapon(weapons[1]), false);

  const reloaded = reloadWeapons(weapons, ["hc-1", "hc-2"]);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.actionCost, 1);
  assert.deepEqual(reloaded.reloadedWeaponIds, ["hc-1", "hc-2"]);
  assert.equal(canFireWeapon(reloaded.weapons[0]), true);
  assert.equal(canFireWeapon(reloaded.weapons[1]), true);

  // End Phase free reload recarrega tudo gratuitamente
  const unloadedAgain = markWeaponsUnloaded(reloaded.weapons, ["hc-1", "hc-2"]);
  const endPhase = reloadAllWeaponsEndPhase(unloadedAgain);
  assert.deepEqual(endPhase.reloadedWeaponIds, ["hc-1", "hc-2"]);
  assert.equal(
    endPhase.weapons.every((w) => !w.unloaded),
    true,
  );
});

void test("BP-02 Unit: Orcish Crossbow suporta modo Ranged (1-2, 2D, 3+, dano 2, reloadRequired) e modo Melee (0, 2D, 3+, dano 2, sem reload)", () => {
  const orcish = {
    ...BLACK_PLAGUE_WEAPON_PROFILES["orcish-crossbow"],
    instanceId: "orcish-1",
  };

  // Modo Ranged: range 1–2, 2 dice, 3+, Dmg 2, reloadRequired: true (inclusive à distância 2)
  const { rng: rngRanged } = createDieSequenceRng([3, 2]);
  const ranged = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z3",
    enemiesInZone: [{ id: "fatty-1", category: "fatty" }],
    weapon: orcish,
    attackMode: "ranged",
    distance: 2,
    hasLineOfSight: true,
    rng: rngRanged,
  });

  assert.equal(ranged.ok, true);
  assert.equal(ranged.attackKind, "ranged");
  assert.equal(ranged.diceRolled, 2);
  assert.deepEqual(ranged.killedEnemyIds, ["fatty-1"]);
  assert.equal(ranged.unloaded, true);

  // Modo Ranged rejeita distância 0 sem Point-Blank
  const { rng: rngRangedZero } = createDieSequenceRng([6, 6]);
  const rangedZero = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z1",
    enemiesInZone: [{ id: "walker-1", category: "walker" }],
    weapon: orcish,
    attackMode: "ranged",
    distance: 0,
    hasLineOfSight: true,
    rng: rngRangedZero,
  });
  assert.equal(rangedZero.ok, false);
  assert.equal(rangedZero.errorCode, COMBAT_ERROR_CODES.OUT_OF_RANGE);

  // Mesmo descarregada no modo Ranged, pode atacar em modo Melee (range 0, 2 dice, 3+, Dmg 2, sem recarga)
  const { rng: rngMelee } = createDieSequenceRng([3, 1]);
  const melee = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z1",
    enemiesInZone: [{ id: "fatty-2", category: "fatty" }],
    weapon: orcish,
    attackMode: "melee",
    weaponUnloaded: true,
    distance: 0,
    rng: rngMelee,
  });

  assert.equal(melee.ok, true);
  assert.equal(melee.attackKind, "melee");
  assert.equal(melee.diceRolled, 2);
  assert.deepEqual(melee.killedEnemyIds, ["fatty-2"]);
  assert.equal(melee.unloaded, false);

  // Regressão: Crossbow (Besta) alcança distância 3 conforme carta oficial (1–3)
  const { rng: rngCrossbow } = createDieSequenceRng([4, 2]);
  const crossbowRange3 = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "Z4",
    enemiesInZone: [{ id: "fatty-3", category: "fatty" }],
    weapon: BLACK_PLAGUE_WEAPON_PROFILES["crossbow"],
    distance: 3,
    hasLineOfSight: true,
    rng: rngCrossbow,
  });
  assert.equal(crossbowRange3.ok, true);
  assert.deepEqual(crossbowRange3.killedEnemyIds, ["fatty-3"]);
});

/* ============================================================================
 * 4. Armadura e Escudo (resolveArmorSave)
 * ============================================================================ */

void test("BP-02 Unit: resolveArmorSave — Leather 5+ com reroll vs Shield 4+ sem reroll, Plate 3+ com reroll, ignoresArmor", () => {
  // Leather (5+) + Shield -> modo 'armor_with_shield_reroll':
  // 3 ferimentos: inicial [5, 4, 2] (1 sucesso, 2 falhos) -> reroll dos 2 falhos juntos [6, 4] (+1 sucesso) = 2 prevenidos, 1 ferimento
  const { rng: rngLeather } = createDieSequenceRng([5, 4, 2, 6, 4]);
  const leatherRes = resolveArmorSave({
    wounds: 3,
    armorTarget: 5,
    shieldTarget: 4,
    hasShield: true,
    mode: "armor_with_shield_reroll",
    rng: rngLeather,
  });
  assert.equal(leatherRes.modeUsed, "armor_with_shield_reroll");
  assert.equal(leatherRes.targetUsed, 5);
  assert.deepEqual(leatherRes.initialRolls, [5, 4, 2]);
  assert.deepEqual(leatherRes.rerollRolls, [6, 4]);
  assert.equal(leatherRes.rerolled, true);
  assert.equal(leatherRes.woundsPrevented, 2);
  assert.equal(leatherRes.woundsTaken, 1);

  // Leather (5+) + Shield -> modo 'shield_only':
  // 3 ferimentos: rola em 4+ SEM reroll -> [4, 3, 2] = 1 prevenido, 2 ferimentos
  const { rng: rngShield, getCalls: getShieldCalls } = createDieSequenceRng([4, 3, 2, 6, 6]);
  const shieldRes = resolveArmorSave({
    wounds: 3,
    armorTarget: 5,
    shieldTarget: 4,
    hasShield: true,
    mode: "shield_only",
    rng: rngShield,
  });
  assert.equal(shieldRes.modeUsed, "shield_only");
  assert.equal(shieldRes.targetUsed, 4);
  assert.equal(shieldRes.rerolled, false);
  assert.deepEqual(shieldRes.rerollRolls, []);
  assert.equal(getShieldCalls(), 3);
  assert.equal(shieldRes.woundsPrevented, 1);
  assert.equal(shieldRes.woundsTaken, 2);

  // Plate (3+) + Shield -> reroll dos falhos em 3+
  const { rng: rngPlate } = createDieSequenceRng([2, 3, 3]);
  const plateRes = resolveArmorSave({
    wounds: 2,
    armorTarget: 3,
    shieldTarget: 4,
    hasShield: true,
    mode: "armor_with_shield_reroll",
    rng: rngPlate,
  });
  assert.equal(plateRes.targetUsed, 3);
  assert.equal(plateRes.rerolled, true);
  assert.equal(plateRes.woundsPrevented, 2);
  assert.equal(plateRes.woundsTaken, 0);

  // ignoresArmor: true (Abomination / Dragon Fire) -> 0 chamadas ao RNG, todos os ferimentos passam
  const { rng: rngIgnored, getCalls: getIgnoredCalls } = createDieSequenceRng([6, 6]);
  const ignoredRes = resolveArmorSave({
    wounds: 2,
    armorTarget: 3,
    shieldTarget: 4,
    hasShield: true,
    mode: "armor_with_shield_reroll",
    ignoresArmor: true,
    rng: rngIgnored,
  });
  assert.equal(ignoredRes.armorIgnored, true);
  assert.equal(ignoredRes.woundsPrevented, 0);
  assert.equal(ignoredRes.woundsTaken, 2);
  assert.equal(getIgnoredCalls(), 0);
});

/* ============================================================================
 * 5. Dragon Fire (Dragon Bile + Torch)
 * ============================================================================ */

void test("BP-02 Unit: Dragon Fire respeita teto de 4 tokens, elimina tudo ignorando armadura, gera zero ruído e dá XP ao lançador", () => {
  let tokens: readonly DragonBileToken[] = [];

  const p1 = placeDragonBileToken(tokens, "Z1", 4, { distance: 0, hasLineOfSight: true });
  assert.equal(p1.ok, true);
  assert.equal(p1.noiseGenerated, false);
  tokens = p1.tokens;

  const p2 = placeDragonBileToken(tokens, "Z2", 4);
  tokens = p2.tokens;
  const p3 = placeDragonBileToken(tokens, "Z3", 4);
  tokens = p3.tokens;
  const p4 = placeDragonBileToken(tokens, "Z4", 4);
  tokens = p4.tokens;
  assert.equal(tokens.length, 4);

  // 5º token move o mais antigo (Z1) para Z5 mantendo exatamente 4 tokens
  const p5 = placeDragonBileToken(tokens, "Z5", 4);
  assert.equal(p5.ok, true);
  assert.equal(p5.tokens.length, 4);
  assert.equal(p5.movedFromZoneId, "Z1");
  assert.equal(
    p5.tokens.some((t) => t.zoneId === "Z1"),
    false,
  );
  assert.equal(
    p5.tokens.some((t) => t.zoneId === "Z5"),
    true,
  );
  tokens = p5.tokens;

  // Ignição em Z5 sem token em Z1 falha
  const noToken = resolveDragonFireIgnition({
    targetZoneId: "Z1",
    dragonBileTokens: tokens,
    zombiesInZone: [{ id: "abom-1", category: "abomination" }],
    survivorsInZone: [],
    throwerSurvivorId: "ann",
  });
  assert.equal(noToken.ok, false);
  assert.equal(noToken.errorCode, COMBAT_ERROR_CODES.NO_DRAGON_BILE_TOKEN);

  // Ignição em Z5 mata Abominação (5 XP) + Necromante (1 XP) + Walker (1 XP) + Sobrevivente de Plate+Shield (0 XP)
  const ignition = resolveDragonFireIgnition({
    targetZoneId: "Z5",
    dragonBileTokens: tokens,
    zombiesInZone: [
      { id: "abom-1", category: "abomination" },
      { id: "necro-1", category: "necromancer" },
      { id: "walker-1", category: "walker" },
    ],
    survivorsInZone: [{ id: "clovis", armorTarget: 3, hasShield: true }],
    throwerSurvivorId: "ann",
    distance: 1,
    hasLineOfSight: true,
  });

  assert.equal(ignition.ok, true);
  assert.equal(ignition.ignoresArmor, true);
  assert.equal(ignition.noiseGenerated, false);
  assert.equal(ignition.remainingTokens.length, 3);
  assert.deepEqual(ignition.killedZombieIds, ["abom-1", "necro-1", "walker-1"]);
  assert.deepEqual(ignition.killedSurvivorIds, ["clovis"]);
  assert.equal(ignition.xpAwardedToSurvivorId, "ann");
  assert.equal(ignition.xpGained, 7);
});

/* ============================================================================
 * 6. Encantamentos (healing, invisibility, repulse, speed)
 * ============================================================================ */

void test("BP-02 Unit: todos os 4 encantamentos, bloqueio sem LoS, limite 1x/turno por cópia e permissão de 2 cópias distintas", () => {
  const graph = createGraph(createSimpleMapInput());

  // 1. Healing
  const heal = castEnchantment({
    enchantmentId: "healing",
    copyInstanceId: "heal-copy-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 1,
    targetSurvivorId: "clovis",
    targetSurvivorWounds: 2,
  });
  assert.equal(heal.ok, true);
  assert.equal(heal.actionCost, 1);
  assert.equal(heal.noiseGenerated, false);
  assert.deepEqual(heal.effect, {
    type: "HEALING",
    targetSurvivorId: "clovis",
    woundsHealed: 1,
    remainingWounds: 1,
  });

  // Bloqueio na 2ª conjuração da MESMA cópia no mesmo turno
  const healRepeat = castEnchantment({
    enchantmentId: "healing",
    copyInstanceId: "heal-copy-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 1,
    castCopyIdsThisTurn: heal.nextCastCopyIdsThisTurn,
    targetSurvivorId: "clovis",
    targetSurvivorWounds: 1,
  });
  assert.equal(healRepeat.ok, false);
  assert.equal(healRepeat.errorCode, COMBAT_ERROR_CODES.ENCHANTMENT_ALREADY_CAST_THIS_TURN);

  // Permissão de 2ª cópia DISTINTA do mesmo encantamento no mesmo turno
  const healSecondCopy = castEnchantment({
    enchantmentId: "healing",
    copyInstanceId: "heal-copy-2",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 1,
    castCopyIdsThisTurn: heal.nextCastCopyIdsThisTurn,
    targetSurvivorId: "clovis",
    targetSurvivorWounds: 1,
  });
  assert.equal(healSecondCopy.ok, true);
  assert.deepEqual(healSecondCopy.nextCastCopyIdsThisTurn, ["heal-copy-1", "heal-copy-2"]);

  // 2. Invisibility
  const invis = castEnchantment({
    enchantmentId: "invisibility",
    copyInstanceId: "invis-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 0,
    targetSurvivorId: "baldric",
  });
  assert.equal(invis.ok, true);
  assert.deepEqual(invis.effect, {
    type: "INVISIBILITY",
    targetSurvivorId: "baldric",
    invisibleUntil: "next_players_phase",
    zombiesIgnoreForLosAndAttacks: true,
  });

  // 3. Repulse (válido de A -> B, bloqueado de A -> C por parede/porta fechada)
  const repulseOk = castEnchantment({
    enchantmentId: "repulse",
    copyInstanceId: "repulse-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 0,
    targetZoneId: "A",
    repulseDestinationZoneId: "B",
    zombiesInTargetZone: [
      { id: "w1", category: "walker" },
      { id: "r1", category: "runner" },
    ],
    graph,
  });
  assert.equal(repulseOk.ok, true);
  assert.deepEqual(repulseOk.effect, {
    type: "REPULSE",
    fromZoneId: "A",
    toZoneId: "B",
    pushedZombieIds: ["w1", "r1"],
  });

  const repulseBlocked = castEnchantment({
    enchantmentId: "repulse",
    copyInstanceId: "repulse-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 0,
    targetZoneId: "A",
    repulseDestinationZoneId: "C",
    graph,
  });
  assert.equal(repulseBlocked.ok, false);
  assert.equal(repulseBlocked.errorCode, COMBAT_ERROR_CODES.INVALID_REPULSE_DESTINATION);

  // 4. Speed + bloqueio sem LoS
  const speedNoLos = castEnchantment({
    enchantmentId: "speed",
    copyInstanceId: "speed-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: false,
    distance: 1,
    targetSurvivorId: "clovis",
  });
  assert.equal(speedNoLos.ok, false);
  assert.equal(speedNoLos.errorCode, COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT);

  const speedOk = castEnchantment({
    enchantmentId: "speed",
    copyInstanceId: "speed-1",
    casterSurvivorId: "baldric",
    equippedInHand: true,
    hasLineOfSight: true,
    distance: 1,
    targetSurvivorId: "clovis",
    isFreeEnchantmentAction: true,
  });
  assert.equal(speedOk.ok, true);
  assert.equal(speedOk.actionCost, 0);
  assert.deepEqual(speedOk.effect, {
    type: "SPEED",
    targetSurvivorId: "clovis",
    freeMoveActionsGranted: 1,
    expiresAt: "end_of_turn",
  });
});
