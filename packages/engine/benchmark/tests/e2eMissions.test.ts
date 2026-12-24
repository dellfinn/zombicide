import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_MISSION_NUMBERS,
  runAllMissionsEngineBenchmark,
  simulateMissionE2E,
} from "../index.ts";

void test("E2E determinístico: mesma missão e mesma seed produzem exatamente o mesmo resultado", () => {
  const first = simulateMissionE2E({ scenarioId: 0, maxRounds: 10, maxCommands: 200 });
  const second = simulateMissionE2E({ scenarioId: 0, maxRounds: 10, maxCommands: 200 });

  assert.equal(second.seed, first.seed);
  assert.equal(second.status, first.status);
  assert.equal(second.roundsCompleted, first.roundsCompleted);
  assert.equal(second.totalCommands, first.totalCommands);
  assert.equal(second.enemiesEliminated, first.enemiesEliminated);
  assert.equal(second.zombiesSpawned, first.zombiesSpawned);
  assert.equal(second.finalRevision, first.finalRevision);
  assert.equal(first.invariantsOk, true);
});

void test("E2E determinístico: todas as 11 missões (0 a 10) executam fluxo completo preservando invariantes", () => {
  const report = runAllMissionsEngineBenchmark({
    maxRounds: 15,
    maxCommandsPerMission: 350,
  });

  assert.equal(report.missions.length, ALL_MISSION_NUMBERS.length);
  for (const mission of report.missions) {
    assert.ok(
      mission.totalCommands > 0,
      `Missão ${mission.scenarioId} deveria executar ao menos 1 comando`,
    );
    assert.equal(
      mission.invariantsOk,
      true,
      `Invariantes violadas na Missão ${mission.scenarioId}: ${mission.invariantsIssues.join(", ")}`,
    );
    assert.deepEqual(
      mission.invariantsIssues,
      [],
      `Invariantes violadas na Missão ${mission.scenarioId}: ${mission.invariantsIssues.join(", ")}`,
    );
  }
});
