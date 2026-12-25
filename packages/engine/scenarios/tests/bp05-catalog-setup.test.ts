import test from "node:test";
import assert from "node:assert/strict";
import { CORE_SURVIVOR_DEFINITIONS, isCoreSurvivorId } from "../../characters/index.ts";
import { BLACK_PLAGUE_WEAPON_PROFILES } from "../../combat/index.ts";
import {
  DEFAULT_MIN_DAMAGE_BY_CATEGORY,
  DEFAULT_XP_BY_CATEGORY,
} from "../../combat/weaponProfiles.ts";
import { BLACK_PLAGUE_ENEMY_DEFINITIONS } from "../../enemies/index.ts";
import { BLACK_PLAGUE_CORE_MINIATURES } from "../../spawning/index.ts";
import {
  computeSpawnScalingRule,
  createPlayableMatch,
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ENEMY_DEFINITIONS,
  DEFAULT_EQUIPMENT_ENTRIES,
  DEFAULT_ITEM_DEFINITIONS,
  distributeStartingEquipment,
  OFFICIAL_EQUIPMENT_CARDS,
  SCENARIO_CATALOG,
  STARTING_EQUIPMENT_POOL,
  VAULT_EQUIPMENT_ENTRIES,
} from "../index.ts";

void test("Unitário: Catálogo oficial contém exatamente as 71 cartas E01–E71 com propriedades corretas", () => {
  assert.equal(OFFICIAL_EQUIPMENT_CARDS.length, 71);

  // Verifica códigos E01..E71 únicos e contínuos
  const codes = OFFICIAL_EQUIPMENT_CARDS.map((c) => c.cardCode);
  const expectedCodes = Array.from({ length: 71 }, (_, i) => `E${String(i + 1).padStart(2, "0")}`);
  assert.deepEqual(codes, expectedCodes);

  // Contagens por pool: 63 padrão + 6 iniciais + 2 Vault = 71
  const standardCount = OFFICIAL_EQUIPMENT_CARDS.filter((c) => c.pool === "standard").length;
  const startingCount = OFFICIAL_EQUIPMENT_CARDS.filter((c) => c.pool === "starting").length;
  const vaultCount = OFFICIAL_EQUIPMENT_CARDS.filter((c) => c.pool === "vault").length;
  assert.equal(standardCount, 63);
  assert.equal(startingCount, 6);
  assert.equal(vaultCount, 2);

  // Soma das cópias em DEFAULT_EQUIPMENT_ENTRIES === 63
  const deckStandardCopies = DEFAULT_EQUIPMENT_ENTRIES.reduce((sum, e) => sum + e.copies, 0);
  assert.equal(deckStandardCopies, 63);

  // Regressão: exatamente 4 cópias de Aaahh!! (E01–E04) no baralho padrão
  const aaahhEntry = DEFAULT_EQUIPMENT_ENTRIES.find((e) => e.definition.id === "aaahh");
  assert.ok(aaahhEntry, "Aaahh!! deve existir em DEFAULT_EQUIPMENT_ENTRIES");
  assert.equal(aaahhEntry.copies, 4);
  const aaahhCards = OFFICIAL_EQUIPMENT_CARDS.filter((c) => c.definitionId === "aaahh");
  assert.deepEqual(
    aaahhCards.map((c) => c.cardCode),
    ["E01", "E02", "E03", "E04"],
  );

  // Regressão: cartas de Vault marcadas com vault: true e AUSENTES do deck padrão
  assert.equal(VAULT_EQUIPMENT_ENTRIES.length, 2);
  for (const vaultEntry of VAULT_EQUIPMENT_ENTRIES) {
    assert.equal(vaultEntry.definition.metadata?.vault, true);
    assert.equal(
      DEFAULT_EQUIPMENT_ENTRIES.some((e) => e.definition.id === vaultEntry.definition.id),
      false,
      `Carta de Vault "${vaultEntry.definition.id}" não pode iniciar no deck padrão`,
    );
  }

  // Orcish Crossbow: vault: true, reloadRequired: true, perfil Ranged (1-2) e Melee (0) 2D / 3+ / dano 2
  assert.equal(Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, "orcish-crossbow"), true);
  const orcish = DEFAULT_ITEM_DEFINITIONS["orcish-crossbow"];
  assert.equal(orcish.metadata?.vault, true);
  assert.equal(orcish.metadata?.reloadRequired, true);
  assert.equal(orcish.metadata?.rangeMin, 1);
  assert.equal(orcish.metadata?.rangeMax, 2);
  assert.equal(orcish.metadata?.dice, 2);
  assert.equal(orcish.metadata?.accuracy, 3);
  assert.equal(orcish.metadata?.damage, 2);
  assert.equal(
    orcish.metadata?.hasMeleeProfile,
    true,
    "orcish-crossbow deve possuir perfil Melee secundário",
  );
  assert.equal(orcish.metadata?.meleeRangeMin, 0);
  assert.equal(orcish.metadata?.meleeRangeMax, 0);
  assert.equal(orcish.metadata?.meleeDice, 2);
  assert.equal(orcish.metadata?.meleeAccuracy, 3);
  assert.equal(orcish.metadata?.meleeDamage, 2);

  // Inferno: vault: true
  assert.equal(Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, "inferno"), true);
  const inferno = DEFAULT_ITEM_DEFINITIONS["inferno"];
  assert.equal(inferno.metadata?.vault, true);

  // Hand Crossbow: reloadRequired: true e dual: true
  assert.equal(Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, "hand-crossbow"), true);
  const handCrossbow = DEFAULT_ITEM_DEFINITIONS["hand-crossbow"];
  assert.equal(handCrossbow.metadata?.reloadRequired, true);
  assert.equal(handCrossbow.metadata?.dual, true);

  // Comidas: xpBonus === 1
  for (const foodId of ["apples", "salted-meat", "water"] as const) {
    assert.equal(
      Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, foodId),
      true,
      `Comida "${foodId}" deve existir`,
    );
    const food = DEFAULT_ITEM_DEFINITIONS[foodId];
    assert.equal(food.metadata?.xpBonus, 1);
  }

  // Munições: ammoReroll ('bow' / 'crossbow')
  assert.equal(DEFAULT_ITEM_DEFINITIONS["plenty-of-arrows"]?.metadata?.ammoReroll, "bow");
  assert.equal(DEFAULT_ITEM_DEFINITIONS["plenty-of-bolts"]?.metadata?.ammoReroll, "crossbow");

  // Dragon Bile, Torch e Encantamentos presentes no catálogo
  for (const requiredId of [
    "dragon-bile",
    "torch",
    "healing",
    "invisibility",
    "repulse",
    "speed",
  ]) {
    assert.equal(
      Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, requiredId),
      true,
      `Item "${requiredId}" deve estar definido`,
    );
  }
});

void test("Regressão: Abomination tem damage === 1, ignoresArmor === true e minDamageToKill === 3", () => {
  assert.equal(Object.hasOwn(DEFAULT_ENEMY_DEFINITIONS, "abomination"), true);
  const abomination = DEFAULT_ENEMY_DEFINITIONS["abomination"];
  assert.equal(abomination.damage, 1);
  assert.notEqual(abomination.damage, 2);
  assert.equal(abomination.ignoresArmor, true);
  assert.equal(abomination.minDamageToKill, 3);
});

void test("Unitário: STARTING_EQUIPMENT_POOL (6 cartas oficiais) e distributeStartingEquipment (cooperativo, duplicata e fallback)", () => {
  assert.equal(STARTING_EQUIPMENT_POOL.length, 6);
  const counts: Record<string, number> = {};
  for (const card of STARTING_EQUIPMENT_POOL) {
    counts[card.definitionId] = (counts[card.definitionId] ?? 0) + 1;
  }
  assert.deepEqual(counts, {
    hammer: 1,
    "mana-blast": 1,
    "short-bow": 1,
    "short-sword": 3,
  });

  // 1. Distribuição cooperativa válida por cardId e por definitionId
  const coop = distributeStartingEquipment(["clovis", "baldric", "silas"], {
    clovis: ["starting:hammer#1"],
    baldric: ["mana-blast"],
    silas: ["starting:short-bow#1", "short-sword"],
  });
  assert.equal(coop.assignments["clovis"].map((i) => i.definitionId).join(","), "hammer");
  assert.equal(coop.assignments["baldric"].map((i) => i.definitionId).join(","), "mana-blast");
  assert.deepEqual(
    coop.assignments["silas"].map((i) => i.definitionId),
    ["short-bow", "short-sword"],
  );
  assert.equal(coop.unassignedPool.length, 2); // sobraram 2 short-swords

  // 2. Rejeição de carta inicial duplicada entre jogadores
  assert.throws(
    () =>
      distributeStartingEquipment(["clovis", "ann"], {
        clovis: ["starting:hammer#1"],
        ann: ["starting:hammer#1"],
      }),
    /já atribuída/,
  );
  assert.throws(
    () =>
      distributeStartingEquipment(["clovis", "ann"], {
        clovis: ["mana-blast"],
        ann: ["mana-blast"],
      }),
    /já atribuída/,
  );

  // 3. Fallback determinístico quando não informada
  const fb1 = distributeStartingEquipment(["clovis", "ann", "nelly"]);
  const fb2 = distributeStartingEquipment(["clovis", "ann", "nelly"]);
  assert.deepEqual(fb1, fb2);
  assert.equal(fb1.assignments["clovis"][0].definitionId, "short-sword");
  assert.equal(fb1.assignments["ann"][0].definitionId, "short-sword");
  assert.equal(fb1.assignments["nelly"][0].definitionId, "short-sword");
});

void test("Unitário: Factory suporta 1, 6, 7, 8 e 9 sobreviventes com spawnScalingRule oficial (p. 37)", () => {
  const cases = [
    { count: 1, addSpawns: 0, limit: 6, extraCards: 0 },
    { count: 6, addSpawns: 0, limit: 6, extraCards: 0 },
    { count: 7, addSpawns: 1, limit: 7, extraCards: 1 },
    { count: 8, addSpawns: 1, limit: 7, extraCards: 2 },
    { count: 9, addSpawns: 2, limit: 8, extraCards: 3 },
  ] as const;

  for (const tc of cases) {
    const rule = computeSpawnScalingRule(tc.count);
    assert.equal(rule.survivorCount, tc.count);
    assert.equal(rule.additionalSpawnTokens, tc.addSpawns);
    assert.equal(rule.necromancerEscapeSpawnLimit, tc.limit);
    assert.equal(rule.extraStartingEquipmentCards, tc.extraCards);

    const match = createPlayableMatch({
      scenarioId: 1,
      seed: 700 + tc.count,
      participants: Array.from({ length: tc.count }, (_, i) => ({
        playerId: `player-${i + 1}`,
      })),
    });

    assert.equal(match.participants.length, tc.count);
    assert.equal(Object.keys(match.characters).length, tc.count);
    assert.equal(Object.keys(match.inventories).length, tc.count);
    assert.deepEqual(match.spawnScalingRule, rule);
    assert.equal(match.mission.necromancerEscapeSpawnLimit, tc.limit);

    // Todos os sobreviventes recebem equipamento inicial
    for (const participant of match.participants) {
      const inv = match.inventories[participant.characterId];
      const totalItems = inv.hands.length + inv.backpack.length + (inv.armor ? 1 : 0);
      assert.ok(totalItems >= 1, `Sobrevivente ${participant.characterId} deve iniciar equipado`);
    }
  }
});

void test("Integração: Quests 8 e 10 separam corretamente cartas especiais do baralho padrão para os Vaults", () => {
  // Quest 8: 1 Dragon Bile + 1 Torch colocados no Vault amarelo; baralho padrão tem 63 cartas
  const match8 = createPlayableMatch({
    scenarioId: 8,
    seed: 808,
    participants: [{ playerId: "p1", characterId: "clovis" }],
  });
  const yellowVault8 = match8.missionDefinition.vaults?.find((v) => v.color === "yellow");
  assert.ok(yellowVault8);
  assert.deepEqual(yellowVault8.initialArtifacts, ["dragon-bile", "torch"]);

  // Quest 10: todas as Dragon Bile retiradas do baralho padrão e colocadas no Vault violeta
  const match10 = createPlayableMatch({
    scenarioId: 10,
    seed: 1010,
    participants: [{ playerId: "p1", characterId: "clovis" }],
  });
  const dragonBileInDeck10 = match10.equipmentDeck.drawPile.filter(
    (c) => c.definitionId === "dragon-bile",
  );
  assert.equal(dragonBileInDeck10.length, 0);
  const violetVault10 = match10.missionDefinition.vaults?.find((v) => v.color === "violet");
  assert.ok(violetVault10);
  assert.equal(
    violetVault10.initialArtifacts.every((id) => id === "dragon-bile"),
    true,
  );

  // Nenhuma carta de Vault aparece no drawPile inicial de nenhum dos 11 cenários
  for (const spec of SCENARIO_CATALOG) {
    const match = createPlayableMatch({
      scenarioId: spec.number,
      seed: 900 + spec.number,
      participants: [{ playerId: "p1", characterId: "clovis" }],
    });
    const vaultInDeck = match.equipmentDeck.drawPile.filter(
      (c) => match.equipmentDeck.definitions[c.definitionId]?.metadata?.vault === true,
    );
    assert.equal(
      vaultInDeck.length,
      0,
      `Cenário ${spec.id} não pode incluir cartas de Vault no drawPile inicial`,
    );
  }
});

void test("Regressão: Paridade estrutural 100% entre BLACK_PLAGUE_WEAPON_PROFILES e DEFAULT_ITEM_DEFINITIONS", () => {
  const officialCombatIds = new Set<string>();
  for (const card of OFFICIAL_EQUIPMENT_CARDS) {
    assert.equal(
      Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, card.definitionId),
      true,
      `Definição "${card.definitionId}" ausente em DEFAULT_ITEM_DEFINITIONS`,
    );
    const def = DEFAULT_ITEM_DEFINITIONS[card.definitionId];
    const isCombatWeapon = def.category === "weapon";
    const isCombatSpell = def.category === "spell" && def.metadata?.enchantment !== true;
    if (isCombatWeapon || isCombatSpell) {
      officialCombatIds.add(card.definitionId);
    }
  }

  const profileIds = new Set(Object.keys(BLACK_PLAGUE_WEAPON_PROFILES));
  assert.deepEqual(
    officialCombatIds,
    profileIds,
    "Conjunto de armas e feitiços de combate oficiais deve corresponder exatamente a BLACK_PLAGUE_WEAPON_PROFILES",
  );

  for (const weaponId of officialCombatIds) {
    const profile = BLACK_PLAGUE_WEAPON_PROFILES[weaponId];
    const def = DEFAULT_ITEM_DEFINITIONS[weaponId];
    const meta = def.metadata ?? {};

    assert.equal(Boolean(def.noisy), Boolean(profile.noisy), `noisy divergente em "${weaponId}"`);
    assert.equal(meta.rangeMin, profile.minRange, `rangeMin divergente em "${weaponId}"`);
    assert.equal(meta.rangeMax, profile.maxRange, `rangeMax divergente em "${weaponId}"`);
    assert.equal(meta.dice, profile.dice, `dice divergente em "${weaponId}"`);
    assert.equal(meta.accuracy, profile.accuracy, `accuracy divergente em "${weaponId}"`);
    assert.equal(meta.damage, profile.damage, `damage divergente em "${weaponId}"`);
    assert.equal(Boolean(meta.dual), Boolean(profile.dual), `dual divergente em "${weaponId}"`);
    assert.equal(
      Boolean(meta.reloadRequired),
      Boolean(profile.reloadRequired),
      `reloadRequired divergente em "${weaponId}"`,
    );

    const expectedAmmoType =
      profile.ammoCategory === "arrows"
        ? "bow"
        : profile.ammoCategory === "bolts"
          ? "crossbow"
          : undefined;
    assert.equal(meta.ammoType, expectedAmmoType, `ammoType divergente em "${weaponId}"`);
    assert.equal(
      meta.meleeBonusDice,
      profile.meleePartnerDiceBonus,
      `meleeBonusDice divergente em "${weaponId}"`,
    );

    const meleeProfile = profile.kind !== "melee" ? profile.profiles?.melee : undefined;
    if (meleeProfile) {
      assert.equal(meta.hasMeleeProfile, true, `hasMeleeProfile divergente em "${weaponId}"`);
      assert.equal(
        meta.meleeRangeMin,
        meleeProfile.minRange,
        `meleeRangeMin divergente em "${weaponId}"`,
      );
      assert.equal(
        meta.meleeRangeMax,
        meleeProfile.maxRange,
        `meleeRangeMax divergente em "${weaponId}"`,
      );
      assert.equal(meta.meleeDice, meleeProfile.dice, `meleeDice divergente em "${weaponId}"`);
      assert.equal(
        meta.meleeAccuracy,
        meleeProfile.accuracy,
        `meleeAccuracy divergente em "${weaponId}"`,
      );
      assert.equal(
        meta.meleeDamage,
        meleeProfile.damage,
        `meleeDamage divergente em "${weaponId}"`,
      );
      assert.equal(
        Boolean(meta.meleeNoisy),
        Boolean(meleeProfile.noisy),
        `meleeNoisy divergente em "${weaponId}"`,
      );
    } else {
      assert.notEqual(meta.hasMeleeProfile, true, `hasMeleeProfile indevido em "${weaponId}"`);
    }
  }
});

void test("Regressão: Paridade estrutural 100% entre inimigos, sobreviventes core e estoque de miniaturas", () => {
  // 1. Inimigos: DEFAULT_ENEMY_DEFINITIONS === BLACK_PLAGUE_ENEMY_DEFINITIONS + constantes de combate
  assert.deepEqual(
    new Set(Object.keys(DEFAULT_ENEMY_DEFINITIONS)),
    new Set(Object.keys(BLACK_PLAGUE_ENEMY_DEFINITIONS)),
  );
  for (const [typeId, canonical] of Object.entries(BLACK_PLAGUE_ENEMY_DEFINITIONS)) {
    const scenarioDef = DEFAULT_ENEMY_DEFINITIONS[typeId];
    assert.equal(scenarioDef.name, canonical.name);
    assert.equal(scenarioDef.actionsPerActivation, canonical.actionsPerActivation);
    assert.equal(scenarioDef.damage, canonical.damage);
    assert.equal(scenarioDef.armor, canonical.armor);
    assert.equal(scenarioDef.maxHealth, canonical.maxHealth);
    assert.equal(scenarioDef.minDamageToKill, canonical.armor);
    assert.equal(scenarioDef.ignoresArmor, canonical.ignoresArmor);
    assert.equal(scenarioDef.canSplit, canonical.canSplit);
    assert.equal(scenarioDef.rewardXp, canonical.rewardXp);
  }
  for (const cat of ["walker", "runner", "necromancer", "fatty", "abomination"] as const) {
    const canonical = BLACK_PLAGUE_ENEMY_DEFINITIONS[cat];
    assert.equal(DEFAULT_MIN_DAMAGE_BY_CATEGORY[cat], canonical.armor);
    assert.equal(DEFAULT_XP_BY_CATEGORY[cat], canonical.rewardXp);
  }

  // 2. Sobreviventes core: DEFAULT_CHARACTER_CATALOG deriva integralmente de CORE_SURVIVOR_DEFINITIONS
  assert.equal(DEFAULT_CHARACTER_CATALOG.length, Object.keys(CORE_SURVIVOR_DEFINITIONS).length);
  for (const charDef of DEFAULT_CHARACTER_CATALOG) {
    assert.equal(isCoreSurvivorId(charDef.id), true);
    if (isCoreSurvivorId(charDef.id)) {
      assert.deepEqual(charDef, CORE_SURVIVOR_DEFINITIONS[charDef.id]);
    }
  }

  // 3. Estoque de miniaturas nos 11 cenários deriva de BLACK_PLAGUE_CORE_MINIATURES
  for (const spec of SCENARIO_CATALOG) {
    const expectedResources =
      spec.number === 0
        ? { ...BLACK_PLAGUE_CORE_MINIATURES, necromancer: 0 }
        : { ...BLACK_PLAGUE_CORE_MINIATURES };
    assert.deepEqual(
      spec.initialResources,
      expectedResources,
      `initialResources divergente em ${spec.id}`,
    );
  }
});
