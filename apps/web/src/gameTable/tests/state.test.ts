import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import {
  computeAudioContextInputs,
  createInitialLogEntry,
  createNextLogEntry,
  isSinglePlayerRoomCode,
  resolveInitialSoloState,
} from "../stateHelpers.ts";

describe("gameTable/stateHelpers (Camada 2)", () => {
  it("isSinglePlayerRoomCode trata null, undefined e string vazia como solo para garantir persistência", () => {
    assert.equal(isSinglePlayerRoomCode(), true);
    assert.equal(isSinglePlayerRoomCode(null), true);
    assert.equal(isSinglePlayerRoomCode(""), true);
    assert.equal(isSinglePlayerRoomCode("   "), true);
    assert.equal(isSinglePlayerRoomCode("AB12"), false);
  });

  it("resolveInitialSoloState prioriza initialSoloState > initialMatch > soloConfig > fallback", () => {
    const explicit = createSoloMatch({
      scenarioId: 2,
      characterIds: ["baldric", "silas"],
      difficulty: "veteran",
      seed: 77,
    });
    assert.equal(
      resolveInitialSoloState({
        scenarioNumber: 4,
        initialSoloState: explicit,
      }),
      explicit,
    );

    const fromMatch = resolveInitialSoloState({
      scenarioNumber: 4,
      initialMatch: explicit.match,
    });
    assert.equal(fromMatch.match, explicit.match);

    const fromConfig = resolveInitialSoloState({
      scenarioNumber: 4,
      soloConfig: {
        scenarioId: 1,
        characterIds: ["clovis", "ann"],
        difficulty: "nightmare",
        seed: 9,
      },
    });
    assert.equal(fromConfig.difficulty, "nightmare");
    assert.equal(fromConfig.match.scenarioNumber, 1);

    const fromFallback = resolveInitialSoloState({
      scenarioNumber: 0,
      playerNames: ["A", "B", "C", "D"],
    });
    assert.equal(fromFallback.match.participants.length, 4);
  });

  it("createInitialLogEntry e createNextLogEntry geram entradas válidas para solo e sala", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly"],
      difficulty: "normal",
      seed: 10,
    });
    const soloLog = createInitialLogEntry({
      isSinglePlayer: true,
      soloState: solo,
      effectiveScenarioNumber: 4,
      timestamp: "10:00",
    });
    assert.equal(soloLog.sequence, 1);
    assert.match(soloLog.message, /Modo Solo/);

    const roomLog = createInitialLogEntry({
      isSinglePlayer: false,
      soloState: solo,
      effectiveScenarioNumber: 4,
      timestamp: "10:00",
    });
    assert.match(roomLog.message, /Cenário 4 iniciado/);

    const next = createNextLogEntry({
      prevLength: 1,
      category: "combat",
      message: "Acerto crítico",
      actorName: "Clovis",
      round: 2,
      nowMs: 12345,
      timestamp: "10:01",
    });
    assert.equal(next.id, "log-2-12345");
    assert.equal(next.sequence, 2);
    assert.equal(next.round, 2);
    assert.equal(next.actorName, "Clovis");
  });

  it("computeAudioContextInputs conta inimigos vivos e detecta sobrevivente crítico", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly"],
      difficulty: "normal",
      seed: 42,
    });
    const inputs = computeAudioContextInputs(solo.match);
    const expectedLiving = solo.match.enemies.filter((e) => e.health > 0);
    assert.equal(inputs.livingEnemyCount, expectedLiving.length);
    assert.equal(inputs.livingEnemyTypeIds.length, expectedLiving.length);
    assert.equal(inputs.hasCriticalSurvivor, false);

    const woundedMatch = {
      ...solo.match,
      characters: {
        ...solo.match.characters,
        clovis: { ...solo.match.characters.clovis, health: 1 },
      },
    };
    assert.equal(computeAudioContextInputs(woundedMatch).hasCriticalSurvivor, true);
  });
});
