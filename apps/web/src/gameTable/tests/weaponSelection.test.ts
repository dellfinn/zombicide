import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeaponProfile } from "../../../../../packages/engine/combat/index.ts";
import {
  createSoloMatch,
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

    // Arma dupla: Besta Orc (melee 0 vs ranged 1-1)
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
    // Besta Orc no modo ranged tem alcance 0–1 (atinge tanto a mesma zona quanto adjacente)
    assert.deepEqual(xbowRangedTargets, ["z-far", "z-near"]);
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
});
