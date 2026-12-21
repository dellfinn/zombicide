import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { projectCharacterSheet } from "../../view/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  getActivatableSkills,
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

void describe("Zombicide: Black Plague — Regras Oficiais (Armas e Habilidades)", () => {
  void it("Regressão: seleção automática de arma escolhe a arma à distância/mágica na 2ª mão quando a 1ª mão é corpo a corpo", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 8201,
      skipDifficultyInitialWave: true,
    });
    const silasZone = state.match.characters.silas.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, silasZone)[0];

    // Espada Curta (0–0) na mão esquerda (slot 0) e Arco Curto (1–1) na mão direita (slot 1)
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          silas: {
            ...state.match.inventories.silas,
            hands: [
              { instanceId: "sword-slot-0", definitionId: "short-sword" },
              { instanceId: "bow-slot-1", definitionId: "short-bow" },
            ],
          },
        },
        enemies: [
          { id: "w-far", typeId: "walker", zoneId: adjZone, health: 1 },
          { id: "w-near", typeId: "walker", zoneId: silasZone, health: 1 },
        ],
      },
    };

    const targets = getValidAttackTargetIds(state, "silas");
    assert.ok(targets.includes("w-far"), "Alvo a 1 zona deve ser válido pelo Arco Curto na 2ª mão");
    assert.ok(
      targets.includes("w-near"),
      "Alvo na mesma zona deve ser válido pela Espada Curta na 1ª mão",
    );

    // Sem weaponId explícito (como a UI envia), atacar w-far deve escolher automaticamente o Arco Curto
    const rangedAtk = dispatchSoloCommand(state, {
      type: "attack",
      targetEnemyId: "w-far",
    });
    assert.equal(rangedAtk.ok, true, rangedAtk.message);
    assert.equal(rangedAtk.combat?.weaponId, "short-bow");
    assert.equal(rangedAtk.combat?.attackKind, "ranged");

    // Sem weaponId explícito, atacar w-near (distância 0) deve escolher a Espada Curta
    const meleeAtk = dispatchSoloCommand(state, {
      type: "attack",
      targetEnemyId: "w-near",
    });
    assert.equal(meleeAtk.ok, true, meleeAtk.message);
    assert.equal(meleeAtk.combat?.weaponId, "short-sword");
    assert.equal(meleeAtk.combat?.attackKind, "melee");
  });

  void it("Regressão: arma descarregada é ignorada em getValidAttackTargetIds e na seleção automática, e porta fechada bloqueia LoS até ser aberta", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["baldric"],
      difficulty: "normal",
      seed: 8301,
      skipDifficultyInitialWave: true,
    });
    const zone = state.match.characters.baldric.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, zone)[0];

    // Besta de Mão descarregada no slot 0 + Explosão de Mana no slot 1
    state = {
      ...state,
      unloadedWeaponIds: ["hc-unloaded"],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          baldric: {
            ...state.match.inventories.baldric,
            hands: [
              { instanceId: "hc-unloaded", definitionId: "hand-crossbow" },
              { instanceId: "mb-ready", definitionId: "mana-blast" },
            ],
          },
        },
        enemies: [{ id: "w-adj", typeId: "walker", zoneId: adjZone, health: 1 }],
      },
    };

    // Besta descarregada sozinha não alcança ninguém
    assert.deepEqual(getValidAttackTargetIds(state, "baldric", "hand-crossbow"), []);
    // Com Explosão de Mana no slot 1, o alvo continua válido e o ataque pula a besta descarregada
    assert.deepEqual(getValidAttackTargetIds(state, "baldric"), ["w-adj"]);
    const atk = dispatchSoloCommand(state, { type: "attack", targetEnemyId: "w-adj" });
    assert.equal(atk.ok, true, atk.message);
    assert.equal(atk.combat?.weaponId, "mana-blast");

    // Porta fechada bloqueia LoS para zumbi atrás dela
    const closedDoor = Object.values(state.match.navigation.graph.doors).find(
      (d) => d.state === "closed",
    )!;
    const [zA, zB] = closedDoor.zones;
    let doorState = placeCharacter(state, "baldric", zA);
    doorState = {
      ...doorState,
      match: {
        ...doorState.match,
        enemies: [{ id: "w-behind-door", typeId: "walker", zoneId: zB, health: 1 }],
      },
    };
    assert.deepEqual(getValidAttackTargetIds(doorState, "baldric"), []);
    const blockedAtk = dispatchSoloCommand(doorState, {
      type: "attack",
      targetEnemyId: "w-behind-door",
    });
    assert.equal(blockedAtk.ok, false);
  });

  void it("Regressão: Ann (Sede de Sangue: Corpo a Corpo) é listada em getActivatableSkills, avança 1–2 zonas até zumbis e executa ataque corpo a corpo gratuito mesmo no último PA", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["ann"],
      difficulty: "normal",
      seed: 8401,
      skipDifficultyInitialWave: true,
    });
    const annZone = state.match.characters.ann.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, annZone)[0];
    assert.ok(adjZone, "Ann precisa de uma zona adjacente aberta");

    // Sem zumbis no alcance 1–2: habilidade existe, mas fica desabilitada com motivo claro
    const skillsNoTarget = getActivatableSkills(state, "ann");
    assert.equal(skillsNoTarget.length, 1);
    assert.equal(skillsNoTarget[0].skillId, "bloodlust_melee");
    assert.equal(skillsNoTarget[0].enabled, false);
    assert.deepEqual(skillsNoTarget[0].validTargetZoneIds, []);

    // Coloca um zumbi a 1 zona de distância e reduz Ann para 1 PA restante (último PA)
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          ann: {
            ...state.match.characters.ann,
            actionsRemaining: 1,
          },
        },
        enemies: [{ id: "w-ann-1", typeId: "walker", zoneId: adjZone, health: 1 }],
      },
    };

    const skillsWithTarget = getActivatableSkills(state, "ann");
    assert.equal(skillsWithTarget[0].enabled, true);
    assert.ok(skillsWithTarget[0].validTargetZoneIds.includes(adjZone));

    // Ativa Sede de Sangue: move Ann para adjZone (-1 PA -> 0 PA) e concede 1 ataque melee gratuito
    const skillRes = dispatchSoloCommand(state, {
      type: "use_skill_action",
      request: {
        skillId: "bloodlust_melee",
        targetZoneId: adjZone,
        distance: 1,
        targetZoneZombieCount: 1,
      },
    });
    assert.equal(skillRes.ok, true, skillRes.message);
    assert.equal(skillRes.state.match.characters.ann.zoneId, adjZone);
    assert.equal(skillRes.state.match.characters.ann.actionsRemaining, 0);
    assert.equal(skillRes.state.match.characters.ann.typedFreeActionsRemaining?.melee, 1);

    // Ficha projetada deve manter o botão de ataque habilitado com 0 PA devido à ação melee gratuita
    const sheetAfterSkill = projectCharacterSheet({
      definition: skillRes.state.match.characterDefinitions.ann,
      state: skillRes.state.match.characters.ann,
      inventory: skillRes.state.match.inventories.ann,
      itemDefinitions: skillRes.state.match.equipmentDeck.definitions,
      activePlayerId: skillRes.state.match.activePlayerId,
      hasValidAttackTarget: true,
    });
    const attackAction = sheetAfterSkill.actions.find((a) => a.action === "attack");
    assert.equal(attackAction?.enabled, true);

    // Encadeia o ataque corpo a corpo gratuito sem gastar PA adicional
    const freeAtk = dispatchSoloCommand(skillRes.state, {
      type: "attack",
      targetEnemyId: "w-ann-1",
      attackMode: "melee",
    });
    assert.equal(freeAtk.ok, true, freeAtk.message);
    assert.equal(freeAtk.combat?.attackKind, "melee");
    assert.equal(freeAtk.state.match.characters.ann.actionsRemaining, 0);
    assert.equal(freeAtk.state.match.characters.ann.typedFreeActionsRemaining?.melee ?? 0, 0);
  });
});
