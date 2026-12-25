import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeaponProfile } from "../../../../../packages/engine/combat/index.ts";
import { getDistance, hasLineOfSight } from "../../../../../packages/engine/navigation/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  getValidAttackTargetIds,
} from "../../../../../packages/engine/singleplayer/index.ts";
import { computeModeHint } from "../viewModelHelpers.ts";
import {
  formatAttackModeBadge,
  getCharacterWeaponPreference,
  getNextAttackMode,
  getWeaponSupportedModes,
  resolveActiveAttackWeapon,
  setCharacterWeaponPreference,
  type WeaponPreferencesByCharacter,
} from "../weaponSelection.ts";

const SHORT_SWORD: WeaponProfile = {
  id: "short_sword",
  instanceId: "inst-sword-1",
  name: "Espada Curta",
  kind: "melee",
  dice: 1,
  accuracy: 4,
  damage: 1,
  minRange: 0,
  maxRange: 0,
  noisy: false,
};

const LONGBOW: WeaponProfile = {
  id: "longbow",
  instanceId: "inst-bow-1",
  name: "Arco Longo",
  kind: "ranged",
  dice: 1,
  accuracy: 3,
  damage: 1,
  minRange: 1,
  maxRange: 3,
  noisy: false,
};

const ORCISH_CROSSBOW: WeaponProfile = {
  id: "orcish_crossbow",
  instanceId: "inst-xbow-1",
  name: "Besta Orc",
  kind: "ranged",
  dice: 1,
  accuracy: 3,
  damage: 2,
  minRange: 1,
  maxRange: 1,
  noisy: false,
  profiles: {
    melee: {
      kind: "melee",
      dice: 1,
      accuracy: 4,
      damage: 1,
      minRange: 0,
      maxRange: 0,
      noisy: false,
    },
    ranged: {
      kind: "ranged",
      dice: 1,
      accuracy: 3,
      damage: 2,
      minRange: 1,
      maxRange: 1,
      noisy: false,
    },
  },
};

describe("gameTable/weaponSelection", () => {
  it("retorna vazio quando não há armas equipadas", () => {
    const res = resolveActiveAttackWeapon({
      equippedWeapons: [],
      selectedWeaponInstanceId: "inst-sword-1",
      selectedAttackMode: "melee",
    });
    assert.equal(res.activeWeapon, null);
    assert.equal(res.activeWeaponInstanceId, null);
    assert.equal(res.activeAttackMode, null);
    assert.deepEqual(res.supportedModes, []);
    assert.equal(res.isDualModeWeapon, false);
  });

  it("seleciona a primeira arma por padrão e respeita seleção explícita por instanceId ou id", () => {
    const defaultRes = resolveActiveAttackWeapon({
      equippedWeapons: [SHORT_SWORD, LONGBOW],
      selectedWeaponInstanceId: null,
      selectedAttackMode: null,
    });
    assert.equal(defaultRes.activeWeaponInstanceId, "inst-sword-1");
    assert.equal(defaultRes.activeAttackMode, "melee");
    assert.equal(defaultRes.isDualModeWeapon, false);

    const byInstance = resolveActiveAttackWeapon({
      equippedWeapons: [SHORT_SWORD, LONGBOW],
      selectedWeaponInstanceId: "inst-bow-1",
      selectedAttackMode: null,
    });
    assert.equal(byInstance.activeWeaponInstanceId, "inst-bow-1");
    assert.equal(byInstance.activeAttackMode, "ranged");

    const byDefinitionId = resolveActiveAttackWeapon({
      equippedWeapons: [SHORT_SWORD, LONGBOW],
      selectedWeaponInstanceId: "longbow",
      selectedAttackMode: null,
    });
    assert.equal(byDefinitionId.activeWeaponInstanceId, "inst-bow-1");
  });

  it("faz fallback para a primeira arma quando a arma anteriormente selecionada foi desequipada", () => {
    const res = resolveActiveAttackWeapon({
      equippedWeapons: [SHORT_SWORD],
      selectedWeaponInstanceId: "inst-bow-1",
      selectedAttackMode: "ranged",
    });
    assert.equal(res.activeWeaponInstanceId, "inst-sword-1");
    assert.equal(res.activeAttackMode, "melee");
  });

  it("suporta armas de modo duplo (Besta Orc) com alternância de modo", () => {
    assert.deepEqual(getWeaponSupportedModes(ORCISH_CROSSBOW), ["melee", "ranged"]);

    const rangedDefault = resolveActiveAttackWeapon({
      equippedWeapons: [ORCISH_CROSSBOW],
      selectedWeaponInstanceId: "inst-xbow-1",
      selectedAttackMode: null,
    });
    assert.equal(rangedDefault.isDualModeWeapon, true);
    assert.equal(rangedDefault.activeAttackMode, "ranged");

    const nextMode = getNextAttackMode(
      rangedDefault.supportedModes,
      rangedDefault.activeAttackMode,
    );
    assert.equal(nextMode, "melee");

    const meleeOverride = resolveActiveAttackWeapon({
      equippedWeapons: [ORCISH_CROSSBOW],
      selectedWeaponInstanceId: "inst-xbow-1",
      selectedAttackMode: nextMode,
    });
    assert.equal(meleeOverride.activeAttackMode, "melee");

    assert.equal(formatAttackModeBadge("melee"), "CORPO");
    assert.equal(formatAttackModeBadge("ranged"), "DIST.");
    assert.equal(formatAttackModeBadge("magic"), "MAGIA");
  });

  it("computeModeHint inclui o rótulo da arma ativa no modo de ataque", () => {
    const hint = computeModeHint({
      activeCharacterName: "Silas",
      activeCharacterActions: 3,
      interactionMode: "attack",
      activeWeaponLabel: "Arco Longo",
    });
    assert.match(hint, /\[Arco Longo\]/);
  });

  it("getValidAttackTargetIds filtra alvos pelo weaponId e attackMode selecionados", () => {
    const solo = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 42,
      skipDifficultyInitialWave: true,
    });

    const heroZone = solo.match.characters.clovis.zoneId;
    const openConn = Object.values(solo.match.navigation.graph.connections).find(
      (c) => c.passage === "open" && (c.from === heroZone || c.to === heroZone),
    );
    assert.ok(openConn !== undefined, "esperava uma conexão aberta a partir da zona inicial");
    const neighborZone = openConn.from === heroZone ? openConn.to : openConn.from;

    // Equipar Espada Curta (alcance 0) e Arco Longo (alcance 1-3)
    const stateTwoWeapons = {
      ...solo,
      match: {
        ...solo.match,
        inventories: {
          ...solo.match.inventories,
          clovis: {
            ...solo.match.inventories.clovis,
            hands: [
              { instanceId: "inst-sword", definitionId: "short-sword" },
              { instanceId: "inst-bow", definitionId: "longbow" },
            ],
          },
        },
        enemies: [
          { id: "z-near", typeId: "walker" as const, zoneId: heroZone, health: 1 },
          { id: "z-far", typeId: "walker" as const, zoneId: neighborZone, health: 1 },
        ],
      },
    };

    const swordTargets = getValidAttackTargetIds(stateTwoWeapons, "clovis", "inst-sword");
    assert.deepEqual(swordTargets, ["z-near"]);

    const bowTargets = getValidAttackTargetIds(stateTwoWeapons, "clovis", "inst-bow");
    assert.deepEqual(bowTargets, ["z-far"]);

    // Arma dupla: Besta Orc (melee 0 vs ranged 1–2)
    const stateDualWeapon = {
      ...solo,
      match: {
        ...solo.match,
        inventories: {
          ...solo.match.inventories,
          clovis: {
            ...solo.match.inventories.clovis,
            hands: [{ instanceId: "inst-xbow", definitionId: "orcish-crossbow" }],
          },
        },
        enemies: [
          { id: "z-near", typeId: "walker" as const, zoneId: heroZone, health: 1 },
          { id: "z-far", typeId: "walker" as const, zoneId: neighborZone, health: 1 },
        ],
      },
    };

    const xbowMeleeTargets = getValidAttackTargetIds(
      stateDualWeapon,
      "clovis",
      "inst-xbow",
      "melee",
    );
    assert.deepEqual(xbowMeleeTargets, ["z-near"]);

    const xbowRangedTargets = getValidAttackTargetIds(
      stateDualWeapon,
      "clovis",
      "inst-xbow",
      "ranged",
    );
    // Besta Orc no modo ranged tem alcance 1–2 (não atinge distância 0 sem Point-Blank)
    assert.deepEqual(xbowRangedTargets, ["z-far"]);

    // Sem attackMode fixo (como a HUD consulta), alvos em 0 (melee) e 1–2 (ranged) são alcançáveis
    const xbowAnyModeTargets = getValidAttackTargetIds(stateDualWeapon, "clovis", "inst-xbow");
    assert.deepEqual(xbowAnyModeTargets, ["z-far", "z-near"]);

    // Mesmo descarregada (ranged bloqueado), a Besta Orc ainda alcança distância 0 em modo melee
    const stateDualUnloaded = {
      ...stateDualWeapon,
      unloadedWeaponIds: ["inst-xbow"],
    };
    const xbowUnloadedTargets = getValidAttackTargetIds(stateDualUnloaded, "clovis", "inst-xbow");
    assert.deepEqual(xbowUnloadedTargets, ["z-near"]);
  });

  it("persiste arma e modo selecionados de forma independente por personagem entre turnos", () => {
    let prefs: WeaponPreferencesByCharacter = {};

    // Clovis escolhe o Arco Longo (mão direita) e Baldric escolhe Besta Orc em modo corpo a corpo
    prefs = setCharacterWeaponPreference(prefs, "clovis", {
      weaponInstanceId: "inst-bow-1",
      attackMode: null,
    });
    prefs = setCharacterWeaponPreference(prefs, "baldric", {
      weaponInstanceId: "inst-xbow-1",
      attackMode: "melee",
    });

    // Ao voltar para Clovis na rodada seguinte, sua escolha continua preservada
    const clovisPref = getCharacterWeaponPreference(prefs, "clovis");
    const clovisResolved = resolveActiveAttackWeapon({
      equippedWeapons: [SHORT_SWORD, LONGBOW],
      selectedWeaponInstanceId: clovisPref.weaponInstanceId,
      selectedAttackMode: clovisPref.attackMode,
    });
    assert.equal(clovisResolved.activeWeaponInstanceId, "inst-bow-1");
    assert.equal(clovisResolved.activeAttackMode, "ranged");

    // Baldric também preserva seu modo selecionado sem interferência
    const baldricPref = getCharacterWeaponPreference(prefs, "baldric");
    const baldricResolved = resolveActiveAttackWeapon({
      equippedWeapons: [SHORT_SWORD, ORCISH_CROSSBOW],
      selectedWeaponInstanceId: baldricPref.weaponInstanceId,
      selectedAttackMode: baldricPref.attackMode,
    });
    assert.equal(baldricResolved.activeWeaponInstanceId, "inst-xbow-1");
    assert.equal(baldricResolved.activeAttackMode, "melee");

    // Personagem sem escolha prévia usa o primeiro equipamento por padrão
    const annPref = getCharacterWeaponPreference(prefs, "ann");
    assert.deepEqual(annPref, { weaponInstanceId: null, attackMode: null });
  });

  it("regressão: Besta Orc ataca zumbis a distância 2 (ranged) e distância 0 (melee, mesmo descarregada)", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 101,
      skipDifficultyInitialWave: true,
    });

    const graph = solo.match.navigation.graph;
    const zoneIds = Object.keys(graph.zones);
    let attackerZone: string | undefined;
    let dist2Zone: string | undefined;
    for (const fromZone of zoneIds) {
      const candidate = zoneIds.find(
        (toZone) =>
          getDistance(graph, fromZone, toZone) === 2 &&
          hasLineOfSight(graph, fromZone, toZone, { maxRange: 2 }),
      );
      if (candidate !== undefined) {
        attackerZone = fromZone;
        dist2Zone = candidate;
        break;
      }
    }
    assert.ok(
      attackerZone !== undefined && dist2Zone !== undefined,
      "esperava um par de zonas em linha de visão à distância 2 na Quest 1",
    );

    const stateWithOrcish = {
      ...solo,
      match: {
        ...solo.match,
        characters: {
          ...solo.match.characters,
          silas: {
            ...solo.match.characters.silas,
            zoneId: attackerZone,
          },
        },
        navigation: {
          ...solo.match.navigation,
          entities: {
            ...solo.match.navigation.entities,
            silas: {
              ...solo.match.navigation.entities.silas,
              zoneId: attackerZone,
            },
          },
        },
        inventories: {
          ...solo.match.inventories,
          silas: {
            ...solo.match.inventories.silas,
            hands: [{ instanceId: "inst-orcish", definitionId: "orcish-crossbow" }],
          },
        },
        enemies: [
          { id: "z-dist0", typeId: "walker" as const, zoneId: attackerZone, health: 1 },
          { id: "z-dist2", typeId: "fatty" as const, zoneId: dist2Zone, health: 2 },
        ],
      },
    };

    const validTargets = getValidAttackTargetIds(stateWithOrcish, "silas", "inst-orcish");
    assert.equal(validTargets.includes("z-dist0"), true);
    assert.equal(validTargets.includes("z-dist2"), true);

    // 1. Disparo à distância 2 (ranged) funciona e descarrega a Besta Orc
    const rangedRes = dispatchSoloCommand(stateWithOrcish, {
      type: "attack",
      targetEnemyId: "z-dist2",
      weaponId: "inst-orcish",
    });
    assert.equal(rangedRes.ok, true, rangedRes.message);
    assert.equal(rangedRes.state.unloadedWeaponIds.includes("inst-orcish"), true);

    // 2. Mesmo descarregada, ataque à distância 0 (melee) ainda funciona sem exigir recarga
    const meleeRes = dispatchSoloCommand(rangedRes.state, {
      type: "attack",
      targetEnemyId: "z-dist0",
      weaponId: "inst-orcish",
    });
    assert.equal(meleeRes.ok, true, meleeRes.message);
  });
});
