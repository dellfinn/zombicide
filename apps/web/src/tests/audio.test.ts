import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { cuePriority, cuesForEvent, selectMusic } from "../audio/events.ts";
import { GameAudio, isAutomatedBrowserEnvironment } from "../audio/useGameAudio.ts";
import { cueFiles, tracks } from "../audio/catalog.ts";
import { audioForSoloResult, createAudioRevisionGate } from "../audio/soloEvents.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../packages/engine/singleplayer/index.ts";

describe("áudio da partida", () => {
  it("só associa dano, eliminação e progressão a resultados confirmados", () => {
    assert.deepEqual(
      cuesForEvent({
        type: "attack",
        weapon: "melee",
        damage: 0,
        defeated: false,
        enemy: "walker",
        xp: 0,
        levelUp: false,
      }),
      ["melee"],
    );
    assert.deepEqual(
      cuesForEvent({
        type: "attack",
        weapon: "magic",
        damage: 2,
        defeated: true,
        enemy: "fatty",
        xp: 1,
        levelUp: true,
      }),
      ["magic", "damage", "fatty", "xp", "level"],
    );
    assert.ok(cuePriority("damage") > cuePriority("move"));
    assert.ok(cuePriority("injury") > cuePriority("turn"));
  });

  it("mantém identidades distintas sem atribuir um som a tipos desconhecidos", () => {
    assert.deepEqual(
      cuesForEvent({
        type: "horde",
        enemies: ["walker", "runner", "fatty", "abomination", "necromancer", "other"],
      }),
      ["walker", "runner", "fatty", "abomination", "necromancer"],
    );
  });

  it("prioriza resultado e perigo sobre presença de inimigos", () => {
    assert.equal(selectMusic("in_progress", 0, false), "exploration");
    assert.equal(selectMusic("in_progress", 1, false), "tension");
    assert.equal(selectMusic("in_progress", 1, true), "critical");
    assert.equal(selectMusic("in_progress", 1, true, true), "critical");
    assert.equal(selectMusic("in_progress", 1, false, true), "combat");
    assert.equal(selectMusic("in_progress", 2, false, true, ["necromancer"]), "necromancy");
    assert.equal(
      selectMusic("in_progress", 2, false, true, ["necromancer", "abomination"]),
      "abomination",
    );
    assert.equal(selectMusic("in_progress", 2, true, true, ["abomination"]), "critical");
    assert.equal(selectMusic("victory", 2, true, true, ["abomination"]), "victory");
    assert.equal(selectMusic("victory", 1, true), "victory");
    assert.equal(selectMusic("defeat", 0, false), "defeat");
  });

  it("inclui faixas variadas nas situações da partida", () => {
    for (const track of ["exploration", "tension", "combat", "critical"] as const) {
      assert.ok(tracks[track].length >= 2, `${track} precisa de mais de uma faixa`);
    }
  });

  it("oferece variações de equipamentos distintas do som de busca", () => {
    assert.ok(cueFiles.equipment.length >= 3);
    assert.ok(cueFiles.equipment.every((file) => !cueFiles.search.includes(file)));
  });

  it("sinaliza equipamento encontrado apenas quando entra no inventário do sobrevivente", () => {
    const base = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const buildingZoneId = Object.values(base.match.navigation.graph.zones).find(
      (z) => z.category === "building" && !base.match.enemies.some((e) => e.zoneId === z.id),
    )!.id;
    const state = {
      ...base,
      match: {
        ...base.match,
        characters: {
          ...base.match.characters,
          clovis: { ...base.match.characters.clovis, zoneId: buildingZoneId },
        },
        navigation: {
          ...base.match.navigation,
          entities: {
            ...base.match.navigation.entities,
            clovis: { ...base.match.navigation.entities.clovis, zoneId: buildingZoneId },
          },
        },
      },
    };
    const command = { type: "search" } as const;
    const result = dispatchSoloCommand(state, command);
    assert.equal(result.ok, true);
    assert.deepEqual(audioForSoloResult(state.match, command, result), [
      { type: "search" },
      { type: "equipment" },
    ]);
    assert.deepEqual(audioForSoloResult(state.match, command, { ...result, state }), [
      { type: "search" },
    ]);
    assert.deepEqual(audioForSoloResult(state.match, command, { ...result, ok: false }), []);
  });

  it("responde somente a comandos aceitos e à horda efetivamente resolvida", () => {
    const state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis"],
      difficulty: "veteran",
      seed: 777,
    });
    const invalid = { type: "move", targetZoneId: "inexistente" } as const;
    assert.deepEqual(
      audioForSoloResult(state.match, invalid, dispatchSoloCommand(state, invalid)),
      [],
    );
    const end = { type: "end_turn" } as const;
    const result = dispatchSoloCommand(state, end);
    assert.equal(result.ok, true);
    assert.ok(result.roundResolution);
    const events = audioForSoloResult(state.match, end, result);
    assert.equal(events[0].type, "turn");
    assert.equal(
      events.filter((event) => event.type === "horde").length,
      Number(result.roundResolution.activatedEnemyCount > 0) +
        Number(result.roundResolution.spawnedEnemies.length > 0),
    );
  });

  it("associa lesões apenas a dano confirmado e não inventa sons de bloqueio", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const command = { type: "end_turn" } as const;
    const result = dispatchSoloCommand(state, command);
    assert.ok(result.roundResolution);
    const attack = {
      enemyId: "enemy",
      targetSurvivorId: "clovis",
      zoneId: "zone",
      damageApplied: 1,
      remainingHealth: 1,
    };
    const withAttacks = {
      ...result,
      roundResolution: {
        ...result.roundResolution,
        enemyAttacks: [attack, { ...attack, damageApplied: 0 }, { ...attack, remainingHealth: 0 }],
      },
    };
    const events = audioForSoloResult(state.match, command, withAttacks);
    assert.equal(events.filter((event) => event.type === "injury").length, 2);
    assert.equal(events.filter((event) => event.type === "survivorDeath").length, 1);
  });

  it("integra o ferimento causado por inimigo com o motor solo", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const enemy = state.match.enemies[0];
    assert.ok(enemy !== undefined);
    const zoneId = state.match.navigation.entities.clovis.zoneId;
    const before = { ...state, match: { ...state.match, enemies: [{ ...enemy, zoneId }] } };
    const command = { type: "end_turn" } as const;
    const result = dispatchSoloCommand(before, command);
    assert.equal(
      result.roundResolution?.enemyAttacks.some((attack) => attack.damageApplied > 0),
      true,
    );
    assert.ok(
      audioForSoloResult(before.match, command, result).some((event) => event.type === "injury"),
    );
  });

  it("emite som para golpe improvisado e usa definições da partida", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const enemy = state.match.enemies[0];
    assert.ok(enemy !== undefined);
    const command = { type: "attack" } as const;
    const combat = {
      attackId: "attack-1",
      attackerId: "clovis",
      attackerName: "Clovis",
      weaponId: "unarmed-strike",
      weaponName: "Golpe Improvisado",
      targetEnemyId: enemy.id,
      targetName: enemy.typeId,
      rolls: [1],
      accuracy: 5,
      hits: 0,
      totalDamage: 0,
      enemyDefeated: false,
      xpGained: 0,
    };
    const result = { ok: true, state, message: "", combat };
    assert.deepEqual(audioForSoloResult(state.match, command, result), [
      {
        type: "attack",
        weapon: "melee",
        damage: 0,
        defeated: false,
        enemy: enemy.typeId,
        xp: 0,
        levelUp: false,
      },
    ]);
    const custom = { ...combat, weaponId: "custom-spell" };
    const before = {
      ...state.match,
      equipmentDeck: {
        ...state.match.equipmentDeck,
        definitions: {
          ...state.match.equipmentDeck.definitions,
          "custom-spell": { id: "custom-spell", name: "Magia", category: "spell" as const },
        },
      },
    };
    assert.equal(
      audioForSoloResult(before, command, { ...result, combat: custom })[0]?.type,
      "attack",
    );
    assert.equal(
      cuesForEvent(audioForSoloResult(before, command, { ...result, combat: custom })[0])[0],
      "magic",
    );
  });

  it("distingue as armas reconhecidas sem atribuir um disparo a outra arma", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const enemy = state.match.enemies[0];
    assert.ok(enemy !== undefined);
    const command = { type: "attack" } as const;
    const combat = {
      attackId: "attack-1",
      attackerId: "clovis",
      attackerName: "Clovis",
      weaponId: "short-sword",
      weaponName: "",
      targetEnemyId: enemy.id,
      targetName: enemy.typeId,
      rolls: [1],
      accuracy: 4,
      hits: 0,
      totalDamage: 0,
      enemyDefeated: false,
      xpGained: 0,
    };
    for (const [weaponId, cue] of [
      ["short-sword", "sword"],
      ["battle-axe", "axe"],
      ["dagger", "dagger"],
      ["longbow", "bow"],
      ["crossbow", "crossbow"],
    ] as const) {
      const events = audioForSoloResult(state.match, command, {
        ok: true,
        state,
        message: "",
        combat: { ...combat, weaponId },
      });
      assert.equal(cuesForEvent(events[0])[0], cue);
    }
  });

  it("associa a espada realmente usada pelo motor ao seu efeito", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const enemy = state.match.enemies[0];
    assert.ok(enemy !== undefined);
    const zoneId = state.match.navigation.entities.clovis.zoneId;
    const before = { ...state, match: { ...state.match, enemies: [{ ...enemy, zoneId }] } };
    const command = { type: "attack", targetEnemyId: enemy.id } as const;
    const result = dispatchSoloCommand(before, command);
    assert.equal(result.ok, true);
    assert.equal(result.combat?.weaponId, "short-sword");
    assert.equal(cuesForEvent(audioForSoloResult(before.match, command, result)[0])[0], "sword");
  });

  it("sinaliza equipamento e farol somente após mudança confirmada", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const base = { ok: true, state, message: "" };
    const item = state.match.inventories.clovis.hands[0];
    assert.ok(item !== undefined);
    const discard = { type: "discard", instanceId: item.instanceId } as const;
    const discarded = dispatchSoloCommand(state, discard);
    assert.equal(discarded.ok, true);
    assert.deepEqual(audioForSoloResult(state.match, discard, discarded), [{ type: "equipment" }]);
    const invalid = { type: "discard", instanceId: "inexistente" } as const;
    assert.deepEqual(
      audioForSoloResult(state.match, invalid, dispatchSoloCommand(state, invalid)),
      [],
    );
    assert.deepEqual(audioForSoloResult(state.match, { type: "interact" }, base), []);
    const updated = {
      ...state,
      match: {
        ...state.match,
        mission: {
          ...state.match.mission,
          activeBeaconZones: [...state.match.mission.activeBeaconZones, "new-beacon"],
        },
      },
    };
    assert.deepEqual(
      audioForSoloResult(state.match, { type: "interact" }, { ...base, state: updated }),
      [{ type: "objective" }],
    );
  });

  it("não repete efeitos de uma mesma revisão e isola partidas", () => {
    const state = createSoloMatch({ scenarioId: 1, characterIds: ["clovis"], seed: 777 });
    const command = { type: "end_turn" } as const;
    const result = dispatchSoloCommand(state, command);
    const gate = createAudioRevisionGate();
    assert.ok(gate(state.match, command, result).length > 0);
    assert.deepEqual(gate(state.match, command, result), []);
    const anotherMatch = { ...state.match, matchId: "another-match" };
    const anotherResult = {
      ...result,
      state: { ...result.state, match: { ...result.state.match, matchId: "another-match" } },
    };
    assert.ok(gate(anotherMatch, command, anotherResult).length > 0);
  });

  it("regressão: inicia o áudio ativado por padrão com desbloqueio automático de autoplay", () => {
    const hookSource = readFileSync(
      fileURLToPath(new URL("../audio/useGameAudio.ts", import.meta.url)),
      "utf8",
    );
    const playerSource = readFileSync(
      fileURLToPath(new URL("../audio/gameAudioPlayer.ts", import.meta.url)),
      "utf8",
    );
    const source = `${hookSource}\n${playerSource}`;
    assert.match(source, /export const DEFAULT_AUDIO_ENABLED = true/);
    assert.match(source, /useState\([\s\S]*DEFAULT_AUDIO_ENABLED/);
    assert.match(source, /new GameAudio\(setError, DEFAULT_AUDIO_ENABLED\)/);
    assert.match(source, /NotAllowedError/);
    assert.match(source, /unlockFromGesture/);
    assert.match(source, /window\.addEventListener\(['"]pointerdown['"], unlock/);
    assert.match(source, /window\.addEventListener\(['"]keydown['"], unlock/);
  });

  it("desabilita completamente o áudio em navegador headless ou controlado por Playwright", () => {
    assert.equal(
      isAutomatedBrowserEnvironment({ webdriver: true, userAgent: "Mozilla/5.0 Chrome/120" }),
      true,
    );
    assert.equal(
      isAutomatedBrowserEnvironment({
        webdriver: false,
        userAgent: "Mozilla/5.0 HeadlessChrome/120.0.0.0",
      }),
      true,
    );
    assert.equal(
      isAutomatedBrowserEnvironment({ webdriver: false, userAgent: "Mozilla/5.0 Playwright/1.48" }),
      true,
    );
    assert.equal(
      isAutomatedBrowserEnvironment({
        webdriver: false,
        userAgent: "Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36",
      }),
      false,
    );
    assert.equal(isAutomatedBrowserEnvironment(), false);

    const errors: string[] = [];
    const audio = new GameAudio(
      (msg) => {
        errors.push(msg);
      },
      true,
      true,
    );
    assert.equal(audio.isEnabled(), false);
    audio.setEnabled(true);
    assert.equal(audio.isEnabled(), false);
    audio.setMusic("combat");
    audio.emit({ type: "turn" });
    assert.deepEqual(errors, []);
  });
});
