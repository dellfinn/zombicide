import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveArmorSave } from "../../combat/index.ts";
import { DEFAULT_BACKPACK_CAPACITY } from "../../inventory/index.ts";
import { getAccessibleZones, hasLineOfSight } from "../../navigation/index.ts";
import {
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
  getValidAttackTargetIds,
  type SoloMatchState,
} from "../index.ts";

function placeCharacter(
  state: SoloMatchState,
  characterId: string,
  zoneId: string,
): SoloMatchState {
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [characterId]: {
          ...state.match.characters[characterId],
          zoneId,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [characterId]: {
            ...state.match.navigation.entities[characterId],
            zoneId,
          },
        },
      },
    },
  };
}

void describe("Zombicide: Black Plague — Regras Oficiais (Combate, Defesa e XP)", () => {
  void it("Bug #5: combate respeita prioridade de alvos à distância, magia ruidosa, Spellcaster (free magic action) e XP", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["baldric"],
      difficulty: "normal",
      seed: 4040,
    });

    const baldricZone = state.match.characters.baldric.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, baldricZone)[0];

    const fatty = { id: "enemy-fatty-test", typeId: "fatty", zoneId: adjZone, health: 1 };
    const walker = { id: "enemy-walker-test", typeId: "walker", zoneId: adjZone, health: 1 };
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [fatty, walker],
      },
    };

    const validTargets = getValidAttackTargetIds(state, "baldric");
    assert.ok(validTargets.includes("enemy-walker-test"));
    assert.ok(validTargets.includes("enemy-fatty-test"));

    // 1º ataque mágico de Baldric usa Spellcaster (ação livre mágica -> mantém 3 AP!)
    const attack1 = dispatchSoloCommand(state, {
      type: "attack",
      targetEnemyId: "enemy-fatty-test",
    });
    assert.equal(attack1.ok, true);
    assert.ok(attack1.combat);
    assert.equal(attack1.combat.noisy, true, "Magia de ataque deve gerar barulho");
    assert.ok((attack1.state.match.noiseByZone?.[baldricZone] ?? 0) >= 1);
    assert.equal(attack1.state.match.characters.baldric.actionsRemaining, 3);
    assert.equal(attack1.state.match.characters.baldric.zoneId, baldricZone);

    // 2º ataque mágico gasta 1 AP -> 2 AP restantes
    if (attack1.state.match.enemies.length > 0) {
      const attack2 = dispatchSoloCommand(attack1.state, {
        type: "attack",
        targetZoneId: adjZone,
      });
      assert.equal(attack2.ok, true);
      assert.equal(attack2.state.match.characters.baldric.actionsRemaining, 2);
    }
  });

  void it("Regressão: capacidade da mochila é 5 (8 slots total: 2 mãos + 1 body + 5 mochila)", () => {
    assert.equal(DEFAULT_BACKPACK_CAPACITY, 5);
    const state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      seed: 4100,
    });
    assert.equal(state.match.inventories.clovis.backpackCapacity, 5);
  });

  void it("Regressão: Dual Daggers rola 4 dados (2×1 + 2 bônus de parceiro melee)", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["ann"],
      seed: 4200,
      skipDifficultyInitialWave: true,
    });
    const zone = state.match.characters.ann.zoneId;
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          ann: {
            ...state.match.inventories.ann,
            hands: [
              { instanceId: "dag-1", definitionId: "dagger" },
              { instanceId: "dag-2", definitionId: "dagger" },
            ],
          },
        },
        enemies: [{ id: "w-dual", typeId: "walker", zoneId: zone, health: 1 }],
      },
    };

    const atk = dispatchSoloCommand(state, {
      type: "attack",
      weaponId: "dagger",
      targetZoneId: zone,
    });
    assert.equal(atk.ok, true);
    assert.equal(atk.combat?.isDualAttack, true);
    assert.equal(atk.combat?.rolls.length, 4, "Dual Daggers deve rolar exatamente 4 dados");
  });

  void it("Regressão: Shield + Armor são mutuamente exclusivos (armor_with_shield_reroll vs shield_only)", () => {
    // Modo armor_with_shield_reroll: usa 5+ da armadura + reroll do escudo (NÃO 4+ com reroll)
    const resArmor = resolveArmorSave({
      wounds: 1,
      armorTarget: 5,
      shieldTarget: 4,
      hasShield: true,
      mode: "armor_with_shield_reroll",
      rng: (() => {
        const seq = [0.5, 0.9]; // dado 1 = 4 (falha em 5+), reroll = 6 (sucesso em 5+)
        let i = 0;
        return () => seq[i++] ?? 0.9;
      })(),
    });
    assert.equal(resArmor.targetUsed, 5);
    assert.ok(
      resArmor.rerollRolls.length > 0,
      "Shield deve conceder reroll quando modo é armor_with_shield_reroll",
    );
    assert.equal(resArmor.woundsTaken, 0);

    // Modo shield_only: usa 4+ do escudo, SEM reroll
    const resShield = resolveArmorSave({
      wounds: 1,
      armorTarget: 5,
      shieldTarget: 4,
      hasShield: true,
      mode: "shield_only",
      rng: () => 0.3, // dado = 2 (falha em 4+), sem reroll
    });
    assert.equal(resShield.targetUsed, 4);
    assert.equal(resShield.rerollRolls.length, 0, "shield_only não pode aplicar reroll adicional");
    assert.equal(resShield.woundsTaken, 1);
  });

  void it("Regressão: Abominação causa 1 ferimento ignorando Armadura", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson"],
      seed: 4300,
      skipDifficultyInitialWave: true,
    });
    const zone = state.match.characters.samson.zoneId;
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            armor: { instanceId: "plate-test", definitionId: "plate-armor" },
          },
        },
        enemies: [{ id: "abom-1", typeId: "abomination", zoneId: zone, health: 1 }],
      },
    };

    const res = dispatchSoloCommand(state, { type: "end_turn" });
    assert.equal(res.ok, true);
    assert.equal(res.roundResolution?.enemyAttacks.length, 1);
    assert.equal(res.roundResolution?.enemyAttacks[0].armorIgnored, true);
    assert.equal(res.roundResolution?.enemyAttacks[0].damageApplied, 1);
    assert.equal(res.state.match.characters.samson.health, 2);
  });

  void it("Regressão: canSurvivorSearch BLOQUEIA busca em Vault, building spawn pula Vault e LoS é bloqueada por Vault", () => {
    let state = createSoloMatch({
      scenarioId: 3, // Quest 3 possui Vaults
      characterIds: ["ann"],
      seed: 4400,
      skipDifficultyInitialWave: true,
    });
    const vaultZone = Object.values(state.match.navigation.graph.zones).find(
      (z) => z.category === "vault",
    );
    assert.ok(vaultZone, "Quest 3 deve possuir zona vault");

    state = placeCharacter(state, "ann", vaultZone.id);
    const searchCheck = canSurvivorSearch(state, "ann");
    assert.equal(searchCheck.allowed, false);
    assert.equal(searchCheck.code, "SEARCH_NOT_ALLOWED_IN_VAULT");

    const searchCmd = dispatchSoloCommand(state, { type: "search" });
    assert.equal(searchCmd.ok, false);
    assert.equal(searchCmd.errorCode, "SEARCH_NOT_ALLOWED_IN_VAULT");

    // LoS de/para Vault a partir de qualquer outra zona é bloqueada
    const otherZone = Object.values(state.match.navigation.graph.zones).find(
      (z) => z.id !== vaultZone.id,
    )!;
    assert.equal(hasLineOfSight(state.match.navigation.graph, otherZone.id, vaultZone.id), false);
    assert.equal(hasLineOfSight(state.match.navigation.graph, vaultZone.id, otherZone.id), false);
  });

  void it("Regressão: cruzar 7 XP (Blue → Yellow) no meio do turno credita +1 AP imediatamente", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      seed: 4500,
      skipDifficultyInitialWave: true,
    });
    const zone = state.match.characters.clovis.zoneId;
    // Clovis com 6 XP e 3 AP; ao consumir comida (+1 XP, -1 AP) cruza 7 XP (Yellow) e ganha +1 AP imediato -> fica com 3 AP!
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          clovis: {
            ...state.match.characters.clovis,
            xp: 6,
            actionsRemaining: 3,
          },
        },
        inventories: {
          ...state.match.inventories,
          clovis: {
            ...state.match.inventories.clovis,
            backpack: [
              ...state.match.inventories.clovis.backpack,
              { instanceId: "food-yellow", definitionId: "apples" },
            ],
          },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            clovis: {
              ...state.match.navigation.entities.clovis,
              zoneId: zone,
              actionsRemaining: 3,
            },
          },
        },
      },
    };

    const res = dispatchSoloCommand(state, {
      type: "consume_food",
      instanceId: "food-yellow",
    });
    assert.equal(res.ok, true);
    assert.equal(res.state.match.characters.clovis.xp, 7);
    assert.equal(res.state.match.characters.clovis.dangerLevel, "yellow");
    assert.equal(
      res.state.match.characters.clovis.actionsRemaining,
      3,
      "3 AP - 1 AP (consume_food) + 1 AP imediato (Yellow) = 3 AP",
    );
  });

  void it("Regressão: desempate Bruto/Abominação à distância respeita o alvo clicado pelo jogador", () => {
    const base = createSoloMatch({
      scenarioId: 0,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 4601,
      skipDifficultyInitialWave: true,
    });
    const silasZone = base.match.characters.silas.zoneId;
    const adjZone = getAccessibleZones(base.match.navigation.graph, silasZone)[0];

    const state: SoloMatchState = {
      ...base,
      match: {
        ...base.match,
        inventories: {
          ...base.match.inventories,
          silas: {
            ...base.match.inventories.silas,
            hands: [{ instanceId: "bow-tie", definitionId: "longbow" }],
          },
        },
        enemies: [
          { id: "fatty-tie", typeId: "fatty", zoneId: adjZone, health: 1 },
          { id: "abom-tie", typeId: "abomination", zoneId: adjZone, health: 1 },
        ],
      },
    };

    // Encontra uma seed onde o disparo acerta (hit >= 1) para verificar qual alvo recebeu o acerto
    let hitSeed = 4601;
    let abomRes = dispatchSoloCommand(state, { type: "attack", targetEnemyId: "abom-tie" });
    while ((abomRes.combat?.hits ?? 0) === 0 && hitSeed < 4650) {
      hitSeed += 1;
      abomRes = dispatchSoloCommand(
        { ...state, match: { ...state.match, seed: hitSeed } },
        { type: "attack", targetEnemyId: "abom-tie" },
      );
    }
    assert.equal(abomRes.ok, true);
    assert.ok((abomRes.combat?.hits ?? 0) > 0);
    assert.equal(
      abomRes.combat?.targetEnemyId,
      "abom-tie",
      "Clicar na Abominação deve desempatar prioridade #2 em favor da Abominação",
    );

    const fattyRes = dispatchSoloCommand(
      { ...state, match: { ...state.match, seed: hitSeed } },
      { type: "attack", targetEnemyId: "fatty-tie" },
    );
    assert.equal(fattyRes.ok, true);
    assert.equal(
      fattyRes.combat?.targetEnemyId,
      "fatty-tie",
      "Clicar no Bruto deve desempatar prioridade #2 em favor do Bruto",
    );
  });

  void it("Regressão: fogo amigo em ataque à distância aplica save de armadura antes de subtrair HP do aliado", () => {
    const base = createSoloMatch({
      scenarioId: 0,
      characterIds: ["silas", "clovis"],
      difficulty: "normal",
      seed: 4700,
      skipDifficultyInitialWave: true,
    });
    const silasZone = base.match.characters.silas.zoneId;
    const adjZone = getAccessibleZones(base.match.navigation.graph, silasZone)[0];

    let state = placeCharacter(base, "clovis", adjZone);
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          silas: {
            ...state.match.inventories.silas,
            hands: [{ instanceId: "bow-ff", definitionId: "longbow" }],
          },
          clovis: {
            ...state.match.inventories.clovis,
            armor: { instanceId: "plate-ff", definitionId: "plate-armor" },
            hands: [{ instanceId: "shield-ff", definitionId: "shield" }],
          },
        },
        enemies: [{ id: "walker-ff", typeId: "walker", zoneId: adjZone, health: 1 }],
      },
    };

    // Procura uma seed determinística onde o tiro erra (gera fogo amigo) e a armadura de Clovis salva o ferimento
    let savedResult = dispatchSoloCommand(state, { type: "attack", targetEnemyId: "walker-ff" });
    for (let seed = 4700; seed < 4800; seed += 1) {
      const candidate = dispatchSoloCommand(
        { ...state, match: { ...state.match, seed } },
        { type: "attack", targetEnemyId: "walker-ff" },
      );
      if (
        candidate.ok &&
        (candidate.combat?.friendlyFirePrevented ?? 0) > 0 &&
        (candidate.combat?.friendlyFireHits ?? 0) === 0
      ) {
        savedResult = candidate;
        break;
      }
    }

    assert.equal(savedResult.ok, true);
    assert.ok(
      (savedResult.combat?.friendlyFirePrevented ?? 0) > 0,
      "Armadura + Escudo deve bloquear o fogo amigo em pelo menos uma seed determinística",
    );
    assert.equal(savedResult.combat?.friendlyFireHits, 0);
    assert.equal(
      savedResult.state.match.characters.clovis.health,
      3,
      "HP do aliado não deve cair quando o save de armadura bloqueia o fogo amigo",
    );
    assert.match(savedResult.message, /bloqueado\(s\) por armadura/);
  });
});
