import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { resolveCommandVfxEvents } from "../boardEvents.ts";
import {
  VFX_CATALOG,
  ZOMBIE_IMPACT_PROFILES,
  getVfxCatalogList,
  resolveDamageTypeForWeapon,
  resolveDeathVfxId,
  resolveEnchantmentVfxId,
  resolveQualityBudget,
  resolveVfxRecipe,
  resolveWeaponVfxId,
  resolveZombieImpactProfile,
} from "../vfxCatalog.ts";
import { VfxParticlePool } from "../vfxParticlePool.ts";
import {
  createPoolSpriteMaterial,
  createVfxGlowMaterial,
  createVfxPillarMaterial,
  createVfxShockwaveMaterial,
  createVfxSlashMaterial,
} from "../vfxShaders.ts";

describe("AAA VFX Catalog — receitas, 3 fases e diferenciação de armas/magias/zumbis", () => {
  it("mantém todas as receitas com 3 fases válidas (Antecipação + Impacto + Dissipação = duração)", () => {
    const list = getVfxCatalogList();
    assert.ok(list.length >= 34, `Esperado >= 34 receitas VFX, obtido ${list.length}`);

    for (const recipe of list) {
      const sum = Number(
        (
          recipe.timing.anticipationSec +
          recipe.timing.impactSec +
          recipe.timing.dissipationSec
        ).toFixed(3),
      );
      assert.equal(
        recipe.durationSec,
        sum,
        `${recipe.id}: durationSec (${recipe.durationSec}) deve somar as 3 fases (${sum})`,
      );
      assert.ok(recipe.timing.impactSec > 0, `${recipe.id} precisa de duração de impacto > 0`);
      assert.ok(
        recipe.timing.dissipationSec > 0,
        `${recipe.id} precisa de duração de dissipação > 0`,
      );
      assert.ok(recipe.shake.intensity >= 0 && recipe.shake.intensity <= 0.22);
    }
  });

  it("diferencia cada família de arma corpo a corpo, longo alcance, magia, crítico, erro e bloqueio", () => {
    assert.equal(resolveWeaponVfxId({ weaponId: "dagger", attackKind: "melee", hits: 1 }), "melee_dagger_flurry");
    assert.equal(resolveWeaponVfxId({ weaponId: "sword", attackKind: "melee", hits: 1 }), "melee_sword_slash");
    assert.equal(resolveWeaponVfxId({ weaponId: "great-sword", attackKind: "melee", hits: 2 }), "melee_greatsword_arc");
    assert.equal(resolveWeaponVfxId({ weaponId: "axe", attackKind: "melee", hits: 1 }), "melee_axe_cleave");
    assert.equal(resolveWeaponVfxId({ weaponId: "hammer", attackKind: "melee", hits: 1 }), "melee_hammer_crush");
    assert.equal(
      resolveWeaponVfxId({ weaponId: "orcish-crossbow", attackKind: "melee", hits: 1 }),
      "melee_improvised_strike",
    );
    assert.equal(
      resolveWeaponVfxId({ weaponId: "sword", attackKind: "melee", hits: 2, isCritical: true }),
      "melee_critical_cleave",
    );
    assert.equal(
      resolveWeaponVfxId({ weaponId: "sword", attackKind: "melee", hits: 0, totalDamage: 0 }),
      "melee_miss_whiff",
    );
    assert.equal(
      resolveWeaponVfxId({ weaponId: "short-bow", attackKind: "ranged", hits: 1, armorBlocked: true }),
      "ranged_ricochet_armor",
    );

    // Ranged
    assert.equal(resolveWeaponVfxId({ weaponId: "longbow", attackKind: "ranged", hits: 1 }), "ranged_arrow_shot");
    assert.equal(resolveWeaponVfxId({ weaponId: "crossbow", attackKind: "ranged", hits: 1 }), "ranged_bolt_shot");
    assert.equal(
      resolveWeaponVfxId({ weaponId: "repeating-crossbow", attackKind: "ranged", hits: 2 }),
      "ranged_repeating_volley",
    );
    assert.equal(
      resolveWeaponVfxId({ weaponId: "orcish-crossbow", attackKind: "ranged", hits: 1 }),
      "ranged_heavy_bolt",
    );

    // Magic
    assert.equal(resolveWeaponVfxId({ weaponId: "mana-blast", attackKind: "magic", hits: 1 }), "magic_mana_blast");
    assert.equal(resolveWeaponVfxId({ weaponId: "fireball", attackKind: "magic", hits: 2 }), "magic_fireball");
    assert.equal(resolveWeaponVfxId({ weaponId: "fire-bolt", attackKind: "magic", hits: 1 }), "magic_fire_bolt");
    assert.equal(
      resolveWeaponVfxId({ weaponId: "lightning-bolt", attackKind: "magic", hits: 1 }),
      "magic_lightning_bolt",
    );
    assert.equal(
      resolveWeaponVfxId({ weaponId: "death-strike", attackKind: "magic", hits: 1 }),
      "magic_death_strike",
    );
    assert.equal(resolveWeaponVfxId({ weaponId: "inferno", attackKind: "magic", hits: 3 }), "magic_inferno");
  });

  it("resolve mortes específicas por tipo de dano e por classe especial de zumbi", () => {
    assert.equal(resolveDeathVfxId(resolveDamageTypeForWeapon("sword", "melee"), "walker"), "death_slash");
    assert.equal(resolveDeathVfxId(resolveDamageTypeForWeapon("hammer", "melee"), "fatty"), "death_blunt");
    assert.equal(resolveDeathVfxId(resolveDamageTypeForWeapon("longbow", "ranged"), "runner"), "death_pierce");
    assert.equal(resolveDeathVfxId(resolveDamageTypeForWeapon("fireball", "magic"), "walker"), "death_fire");
    assert.equal(resolveDeathVfxId(resolveDamageTypeForWeapon("lightning-bolt", "magic"), "runner"), "death_magic");
    assert.equal(resolveDeathVfxId("heavy_cleave", "abomination"), "death_abomination");
    assert.equal(resolveDeathVfxId("slash", "necromancer"), "death_necromancer");
  });

  it("diferencia perfis de impacto por classe de zumbi e os 4 encantamentos oficiais", () => {
    assert.ok(ZOMBIE_IMPACT_PROFILES.fatty.bloodCountScale > ZOMBIE_IMPACT_PROFILES.walker.bloodCountScale);
    assert.ok(ZOMBIE_IMPACT_PROFILES.abomination.shakeScale > ZOMBIE_IMPACT_PROFILES.fatty.shakeScale);
    assert.ok(ZOMBIE_IMPACT_PROFILES.runner.bloodSpeedScale > ZOMBIE_IMPACT_PROFILES.walker.bloodSpeedScale);
    assert.ok(resolveZombieImpactProfile("necromante").secondaryEnergyColor !== undefined);

    assert.equal(resolveEnchantmentVfxId("healing"), "enchant_healing");
    assert.equal(resolveEnchantmentVfxId("invisibility"), "enchant_invisibility");
    assert.equal(resolveEnchantmentVfxId("repulse"), "enchant_repulse");
    assert.equal(resolveEnchantmentVfxId("speed"), "enchant_speed");
  });
});

describe("VfxParticlePool e Shaders TSL WebGPU", () => {
  it("constrói todos os NodeMaterials TSL válidos para WebGPU/WebGL2", () => {
    const slash = createVfxSlashMaterial();
    const shock = createVfxShockwaveMaterial();
    const pillar = createVfxPillarMaterial();
    const glow = createVfxGlowMaterial();
    const spriteSpark = createPoolSpriteMaterial("spark_add");
    const spriteBlood = createPoolSpriteMaterial("blood_norm");

    assert.equal(slash.material.isNodeMaterial, true);
    assert.equal(shock.material.isNodeMaterial, true);
    assert.equal(pillar.material.isNodeMaterial, true);
    assert.equal(glow.material.isNodeMaterial, true);
    assert.equal(spriteSpark.isSpriteNodeMaterial, true);
    assert.equal(spriteSpark.blending, THREE.AdditiveBlending);
    assert.equal(spriteBlood.isSpriteNodeMaterial, true);
    assert.equal(spriteBlood.blending, THREE.NormalBlending);

    slash.uPrimary.value.set(2.5, 1.2, 0.4);
    assert.equal(slash.uPrimary.value.x, 2.5);

    slash.material.dispose();
    shock.material.dispose();
    pillar.material.dispose();
    glow.material.dispose();
    spriteSpark.dispose();
    spriteBlood.dispose();
  });

  it("reutiliza pool fixo sob stress (50 impactos simultâneos), respeita qualidade e expira até 0 partículas", () => {
    const lowBudget = resolveQualityBudget("low");
    const highBudget = resolveQualityBudget("high");
    assert.ok(lowBudget.countMultiplier < highBudget.countMultiplier);
    assert.ok(lowBudget.maxParticlesPerChannel < highBudget.maxParticlesPerChannel);

    const pool = new VfxParticlePool("medium");
    const recipe = resolveVfxRecipe("dragon_fire_inferno");
    for (let i = 0; i < 50; i += 1) {
      pool.spawnRecipe({
        recipe,
        target: [i * 0.2, 0, -i * 0.1],
        origin: [0, 0, 2],
        zombieClass: i % 2 === 0 ? "abomination" : "fatty",
        seed: i + 1,
        quality: "medium",
      });
    }

    assert.equal(pool.update(0.016), true);
    const midStats = pool.getStats();
    assert.ok(midStats.activeParticles > 0);
    assert.ok(
      midStats.activeParticles <= midStats.totalCapacity,
      `Pool excedeu capacidade: ${midStats.activeParticles} > ${midStats.totalCapacity}`,
    );

    // Avança 3 segundos em passos de 50ms -> todas as partículas devem se desativar sozinhas
    for (let step = 0; step < 70; step += 1) {
      pool.update(0.05);
    }
    assert.equal(pool.getStats().activeParticles, 0);
    pool.dispose();
  });
});

describe("resolveCommandVfxEvents — integração com mecânicas reais do motor", () => {
  const baseMatch = {
    matchId: "m-vfx",
    scenarioId: "scenario-4-famine",
    activePlayerId: "solo-1",
    participants: [{ playerId: "solo-1", characterId: "clovis", displayName: "Clovis" }],
    characters: {
      clovis: { zoneId: "z1", dangerLevel: "blue", health: 3 },
      ann: { zoneId: "z2", dangerLevel: "blue", health: 3 },
    },
    navigation: {
      entities: { clovis: { zoneId: "z1" }, ann: { zoneId: "z2" } },
      graph: { doors: {}, connections: {} },
    },
    enemyDefinitions: {
      walker: { rewardXp: 1 },
      abomination: { rewardXp: 5 },
    },
    enemies: [
      { id: "w1", typeId: "walker", zoneId: "z1", health: 1 },
      { id: "ab1", typeId: "abomination", zoneId: "z2", health: 3 },
    ],
  } as unknown as Parameters<typeof resolveCommandVfxEvents>[2];

  it("emite VFX específico de magia + morte de Abominação + Level Up ao subir de perigo", () => {
    const afterMatch = {
      ...baseMatch,
      characters: {
        ...baseMatch.characters,
        clovis: { zoneId: "z1", dangerLevel: "yellow", health: 3 },
      },
    };
    const events = resolveCommandVfxEvents(
      { type: "attack", targetEnemyId: "ab1", weaponId: "lightning-bolt", attackMode: "magic" },
      {
        ok: true,
        message: "ok",
        state: { match: afterMatch } as never,
        combat: {
          attackId: "atk-1",
          attackerId: "clovis",
          attackerName: "Clovis",
          weaponId: "lightning-bolt",
          weaponName: "Lightning Bolt",
          attackKind: "magic",
          targetZoneId: "z2",
          targetEnemyId: "ab1",
          targetName: "Abominação",
          rolls: [6, 6],
          accuracy: 4,
          hits: 2,
          totalDamage: 3,
          enemyDefeated: true,
          xpGained: 5,
        },
      },
      baseMatch,
    );

    assert.equal(events.length, 2);
    assert.equal(events[0].vfxId, "magic_lightning_bolt");
    assert.equal(events[0].deathVfxId, "death_abomination");
    assert.equal(events[0].isCritical, true);
    assert.equal(events[1].vfxId, "level_up_burst");
  });

  it("emite defesa de escudo e ferimento de sobrevivente na resolução da fase dos zumbis", () => {
    const events = resolveCommandVfxEvents(
      { type: "end_turn" },
      {
        ok: true,
        message: "ok",
        state: { match: baseMatch } as never,
        roundResolution: {
          roundCompleted: 1,
          nextRound: 2,
          activatedEnemyCount: 2,
          enemyAttacks: [
            {
              enemyId: "w1",
              targetSurvivorId: "clovis",
              zoneId: "z1",
              damageApplied: 0,
              remainingHealth: 3,
              blockedByArmor: true,
            },
            {
              enemyId: "ab1",
              targetSurvivorId: "ann",
              zoneId: "z2",
              damageApplied: 1,
              remainingHealth: 2,
              blockedByArmor: false,
            },
          ],
          extinguishedLights: [],
          spawnedEnemies: [],
          pressureLevel: 0,
          missionStatus: "in_progress",
        },
      },
      baseMatch,
    );

    assert.equal(events.length, 2);
    assert.equal(events[0].vfxId, "defense_shield_block");
    assert.equal(events[0].badgeText, "BLOQUEADO!");
    assert.equal(events[1].vfxId, "survivor_wound");
    assert.equal(events[1].badgeText, "-1 PV");
  });

  it("emite Dragon Fire e Encantamentos diretamente dos comandos reais", () => {
    const healEvents = resolveCommandVfxEvents(
      { type: "cast_enchantment", enchantmentId: "healing", targetSurvivorId: "ann" },
      { ok: true, message: "ok", state: { match: baseMatch } as never },
      baseMatch,
    );
    assert.equal(healEvents[0]?.vfxId, "enchant_healing");

    const fireEvents = resolveCommandVfxEvents(
      { type: "ignite_dragon_fire", targetZoneId: "z2" },
      { ok: true, message: "ok", state: { match: baseMatch } as never },
      baseMatch,
    );
    assert.equal(fireEvents[0]?.vfxId, "dragon_fire_inferno");
    assert.equal(fireEvents[0]?.deathVfxId, "death_abomination");
    assert.equal(fireEvents[0]?.xp, 5);
  });

  it("expõe catálogo compatível com a Galeria VFX sem campos vazios", () => {
    for (const id of Object.keys(VFX_CATALOG) as (keyof typeof VFX_CATALOG)[]) {
      const entry = VFX_CATALOG[id];
      assert.ok(entry.label.length > 0);
      assert.ok(entry.subtitle.length > 0);
    }
  });
});
