import test from "node:test";
import assert from "node:assert/strict";
import { createEquipmentDeck, type ItemDefinition } from "../../equipment/index.ts";
import { rollDice } from "../../random/index.ts";
import { createTurnMatch, joinSeat, startMatch } from "../../turns/index.ts";
import {
  createTrackedSeededRandom,
  deserializeMatchSnapshot,
  PERSISTENCE_SCHEMA_VERSION,
  serializeMatchSnapshot,
} from "../index.ts";

const SWORD: ItemDefinition = { id: "sword", name: "Espada", category: "weapon", handsRequired: 1 };
const TORCH: ItemDefinition = { id: "torch", name: "Tocha", category: "utility", handsRequired: 1 };

void test("C12: serializa e restaura cenário, revisão, turnos, pilhas, reservas e RNG sem repetir sorteios", () => {
  const rngBefore = createTrackedSeededRandom(2026);
  const deck = createEquipmentDeck([
    { definition: SWORD, copies: 4 },
    { definition: TORCH, copies: 4 },
  ]);
  let match = createTurnMatch({
    matchId: "match-c12",
    roomCode: "ponte",
    scenarioId: "scenario-1-beacon-exit",
    deck,
  });
  match = joinSeat(match, { sessionId: "s1", displayName: "Alice" }).state;
  match = joinSeat(match, { sessionId: "s2", displayName: "Bob" }).state;
  match = startMatch(match, rngBefore.next).state;

  // Executa uma rolagem antes de salvar
  const roll1 = rollDice(3, rngBefore.next);
  const checkpoint = rngBefore.checkpoint();

  const raw = serializeMatchSnapshot({
    schemaVersion: PERSISTENCE_SCHEMA_VERSION,
    savedAt: "2026-12-17T22:00:00Z",
    match,
    reservesByType: { walker: 10, runner: 4 },
    rng: checkpoint,
    processedCommandIds: ["cmd-1"],
  });

  // Compara próxima rolagem em execução contínua vs restaurada
  const uninterruptedNext = rollDice(4, rngBefore.next);

  const restored = deserializeMatchSnapshot(raw);
  assert.deepEqual(restored.match, match);
  assert.deepEqual(restored.reservesByType, { walker: 10, runner: 4 });
  assert.deepEqual(restored.rng, checkpoint);

  const rngRestored = createTrackedSeededRandom(restored.rng.seed, restored.rng.callsConsumed);
  const restoredNext = rollDice(4, rngRestored.next);
  assert.deepEqual(restoredNext, uninterruptedNext);
  assert.notDeepEqual(restoredNext.rolls, roll1.rolls);
});

void test("C12: rejeita JSON corrompido ou versão de esquema incompatível", () => {
  assert.throws(() => deserializeMatchSnapshot("{invalido"), /corrompido/i);
  assert.throws(
    () => deserializeMatchSnapshot(JSON.stringify({ schemaVersion: 999 })),
    /incompatível/i,
  );
});
