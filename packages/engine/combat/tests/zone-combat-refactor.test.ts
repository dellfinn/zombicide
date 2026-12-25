import assert from "node:assert/strict";
import test from "node:test";
import type { RandomSource } from "../../random/index.ts";
import * as combatBarrel from "../index.ts";
import {
  getZombieTargetingPriority,
  orderEnemiesForAttack,
  selectHitTargetIndex,
  sortEnemiesByTargetingPriority,
} from "../targeting.ts";
import type { CombatZoneEnemy } from "../types.ts";
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  DEFAULT_MIN_DAMAGE_BY_CATEGORY,
  DEFAULT_XP_BY_CATEGORY,
  resolveActiveWeaponMode,
} from "../weaponProfiles.ts";
import * as zoneCombat from "../zone-combat.ts";
import { resolveCombatAttack } from "../zone-combat.ts";

function makeSequenceRng(faces: readonly number[]): RandomSource {
  let index = 0;
  return (): number => {
    const face = faces[index % faces.length];
    index++;
    return (face - 1) / 6 + 0.01;
  };
}

void test("combat/weaponProfiles: constantes, perfis duplos (orcish-crossbow) e modo inválido", () => {
  assert.equal(DEFAULT_MIN_DAMAGE_BY_CATEGORY.walker, 1);
  assert.equal(DEFAULT_MIN_DAMAGE_BY_CATEGORY.fatty, 2);
  assert.equal(DEFAULT_MIN_DAMAGE_BY_CATEGORY.abomination, 3);
  assert.equal(DEFAULT_XP_BY_CATEGORY.abomination, 5);

  const orcish = BLACK_PLAGUE_WEAPON_PROFILES["orcish-crossbow"];
  const ranged = resolveActiveWeaponMode(orcish, "ranged");
  const melee = resolveActiveWeaponMode(orcish, "melee");
  const magic = resolveActiveWeaponMode(orcish, "magic");

  assert.ok(ranged);
  assert.equal(ranged.kind, "ranged");
  assert.equal(ranged.minRange, 1);
  assert.equal(ranged.maxRange, 2);
  assert.equal(ranged.dice, 2);
  assert.equal(ranged.accuracy, 3);
  assert.equal(ranged.damage, 2);
  assert.equal(ranged.reloadRequired, true);

  assert.ok(melee);
  assert.equal(melee.kind, "melee");
  assert.equal(melee.minRange, 0);
  assert.equal(melee.maxRange, 0);
  assert.equal(melee.dice, 2);
  assert.equal(melee.accuracy, 3);
  assert.equal(melee.damage, 2);
  assert.equal(melee.reloadRequired, false);

  assert.equal(magic, null);
});

void test("combat/targeting: prioridade Ranged/Magic, desempate Fatty/Abomination e seleção Melee", () => {
  const enemies: CombatZoneEnemy[] = [
    { id: "n1", category: "necromancer" },
    { id: "r1", category: "runner" },
    { id: "a1", category: "abomination" },
    { id: "f1", category: "fatty" },
    { id: "w1", category: "walker" },
  ];

  assert.ok(getZombieTargetingPriority("walker") < getZombieTargetingPriority("fatty", "fatty"));
  assert.ok(
    getZombieTargetingPriority("abomination", "abomination") <
      getZombieTargetingPriority("fatty", "abomination"),
  );

  const sortedFattyFirst = sortEnemiesByTargetingPriority(enemies, "fatty");
  assert.deepEqual(
    sortedFattyFirst.map((e) => e.id),
    ["w1", "f1", "a1", "r1", "n1"],
  );

  const sortedAbomFirst = sortEnemiesByTargetingPriority(enemies, "abomination");
  assert.deepEqual(
    sortedAbomFirst.map((e) => e.id),
    ["w1", "a1", "f1", "r1", "n1"],
  );

  // Melee respeita ordem preferida e pula alvo invulnerável quando há alvo eliminável
  const meleeOrdered = orderEnemiesForAttack(enemies, "melee", ["a1", "r1"]);
  assert.equal(meleeOrdered[0].id, "a1");
  assert.equal(meleeOrdered[1].id, "r1");
  assert.equal(selectHitTargetIndex(meleeOrdered, "melee", 1), 1);

  // Ranged sempre retorna índice 0 (bloqueia demais alvos)
  assert.equal(selectHitTargetIndex(meleeOrdered, "ranged", 1), 0);
});

void test("combat/zone-combat: resolveCombatAttack aplica prioridade, reroll antes do fogo amigo e preserva exports", () => {
  const shortBow = BLACK_PLAGUE_WEAPON_PROFILES["short-bow"];
  // 2 dados: 1 acerto (4), 1 erro (1). Com ammoRerollAvailable, rerola o erro -> 2 (erro ainda) -> 1 friendly fire
  const res = resolveCombatAttack({
    attackerId: "silas",
    targetZoneId: "z1",
    weapon: shortBow,
    diceBonus: 1,
    distance: 1,
    hasLineOfSight: true,
    ammoRerollAvailable: true,
    enemiesInZone: [
      { id: "r1", category: "runner" },
      { id: "f1", category: "fatty" },
    ],
    survivorsInZone: [
      { id: "silas" },
      { id: "clovis", armorTarget: 4, hasShield: false, armorSaveMode: "armor_with_shield_reroll" },
    ],
    resolveFriendlyFireArmorSaves: true,
    // Rolagem 1: 4 (hit), Rolagem 2: 1 (miss), Reroll munição: 2 (miss), Armor save Clovis: 5 (salvo)
    rng: makeSequenceRng([4, 1, 2, 5]),
  });

  assert.equal(res.ok, true);
  assert.equal(res.ammoRerollUsed, true);
  assert.deepEqual(res.ammoRerollRolls, [2]);
  assert.equal(res.totalHits, 1);
  assert.equal(res.totalMisses, 1);
  // Em Ranged, Fatty tem prioridade sobre Runner; dano 1 desperdiçado no Fatty (minDamage=2)
  assert.equal(res.hitsApplied.length, 1);
  assert.equal(res.hitsApplied[0].enemyId, "f1");
  assert.equal(res.hitsApplied[0].wasted, true);
  assert.deepEqual(res.killedEnemyIds, []);

  // Friendly fire não atinge o atacante (silas) e resolve armor save em Clovis
  assert.equal(res.friendlyFire.length, 1);
  assert.equal(res.friendlyFire[0].survivorId, "clovis");
  assert.equal(res.friendlyFire[0].hits, 1);
  assert.equal(res.friendlyFire[0].armorSave?.woundsPrevented, 1);
  assert.equal(res.friendlyFire[0].armorSave?.woundsTaken, 0);

  // Contrato público de zone-combat.ts e combat/index.ts intacto
  const expectedZoneExports = [
    "BLACK_PLAGUE_WEAPON_PROFILES",
    "calculateAttackDice",
    "getZombieTargetingPriority",
    "resolveCombatAttack",
    "sortEnemiesByTargetingPriority",
  ] as const;

  for (const name of expectedZoneExports) {
    assert.equal(
      (combatBarrel as Record<string, unknown>)[name],
      (zoneCombat as Record<string, unknown>)[name],
      `Export "${name}" divergente entre combat/index.ts e zone-combat.ts`,
    );
  }
});
