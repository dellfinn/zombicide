import test from "node:test";
import assert from "node:assert/strict";
import {
  generateSyntheticStressDataset,
  runScenarioSwitchBenchmark,
  SYNTHETIC_PIECES_COUNT,
  SYNTHETIC_TOTAL_CARDS_COUNT,
} from "../index.ts";

void test("C14: gera exatamente 71 peças e 125 cartas sintéticas e preserva contagens após 10 trocas de cenário", () => {
  const dataset = generateSyntheticStressDataset();
  assert.equal(dataset.totalPieces, SYNTHETIC_PIECES_COUNT);
  assert.equal(dataset.totalCards, SYNTHETIC_TOTAL_CARDS_COUNT);
  assert.equal(dataset.equipmentDeck.drawPile.length, 71);
  assert.equal(dataset.spawnCards.length, 54);

  const metrics = runScenarioSwitchBenchmark(10);
  assert.equal(metrics.switches, 10);
  assert.equal(metrics.finalZoneCount, metrics.initialZoneCount);
  assert.equal(metrics.finalMiniatureCount, metrics.initialMiniatureCount);
  assert.equal(metrics.finalMiniatureCount, 71);
});
