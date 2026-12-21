import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createEquipmentDeck, type ItemDefinition } from "../../packages/engine/equipment/index.ts";
import {
  createTrackedSeededRandom,
  PERSISTENCE_SCHEMA_VERSION,
} from "../../packages/engine/persistence/index.ts";
import { rollDice } from "../../packages/engine/random/index.ts";
import {
  createTurnMatch,
  endPlayerTurn,
  joinSeat,
  startMatch,
} from "../../packages/engine/turns/index.ts";
import { FileMatchStore } from "./persistence.ts";

const ITEMS: readonly ItemDefinition[] = [
  { id: "sword", name: "Espada", category: "weapon", handsRequired: 1 },
  { id: "lantern", name: "Lanterna", category: "utility", handsRequired: 1 },
];

void test("C12: após reinício simulado do servidor, retoma mesma rodada, pilhas, reservas e sorteios sem redistribuir cartas", async () => {
  const dir = await mkdtemp(join(tmpdir(), "vigilia-c12-"));
  try {
    // Instância 1 do servidor
    const storeBeforeRestart = new FileMatchStore(dir);
    const rng1 = createTrackedSeededRandom(777);
    const deck = createEquipmentDeck(ITEMS.map((definition) => ({ definition, copies: 4 })));

    let match = createTurnMatch({
      matchId: "match-restart-1",
      roomCode: "ponte-norte",
      scenarioId: "scenario-2-cart-escort",
      deck,
    });
    match = joinSeat(match, { sessionId: "sess-1", displayName: "Ana" }).state;
    match = joinSeat(match, { sessionId: "sess-2", displayName: "Bruno" }).state;
    match = startMatch(match, rng1.next).state;
    match = endPlayerTurn(match, "sess-1").state;

    // Rolagem antes do reinício
    rollDice(2, rng1.next);

    await storeBeforeRestart.save({
      schemaVersion: PERSISTENCE_SCHEMA_VERSION,
      savedAt: "2026-12-17T22:10:00Z",
      match,
      reservesByType: { walker: 14, runner: 5 },
      rng: rng1.checkpoint(),
      processedCommandIds: ["cmd-init"],
    });

    // Outra sala isolada
    const otherDeck = createEquipmentDeck(ITEMS.map((definition) => ({ definition, copies: 2 })));
    const otherMatch = createTurnMatch({
      matchId: "match-other",
      roomCode: "torre-sul",
      scenarioId: "scenario-3-hold-beacons",
      deck: otherDeck,
    });
    await storeBeforeRestart.save({
      schemaVersion: PERSISTENCE_SCHEMA_VERSION,
      savedAt: "2026-12-17T22:10:01Z",
      match: otherMatch,
      reservesByType: { walker: 20 },
      rng: { seed: 1, callsConsumed: 0 },
      processedCommandIds: [],
    });

    // Captura próximo sorteio esperado caso não houvesse reinício
    const expectedNextRoll = rollDice(3, rng1.next);

    // Instância 2 do servidor (reinício completo)
    const storeAfterRestart = new FileMatchStore(dir);
    assert.deepEqual(await storeAfterRestart.listRoomCodes(), ["ponte-norte", "torre-sul"]);

    const loaded = await storeAfterRestart.load("ponte-norte");
    assert.ok(loaded);
    assert.equal(loaded.match.scenarioId, "scenario-2-cart-escort");
    assert.equal(loaded.match.round, match.round);
    assert.equal(loaded.match.revision, match.revision);
    assert.equal(loaded.match.activeSessionId, "sess-2");
    assert.deepEqual(loaded.match.deck, match.deck);
    assert.deepEqual(loaded.match.inventories, match.inventories);
    assert.deepEqual(loaded.reservesByType, { walker: 14, runner: 5 });

    // Retomar não permite redistribuir cartas
    const retryStart = startMatch(loaded.match, createTrackedSeededRandom(1).next);
    assert.equal(retryStart.ok, false);
    assert.equal(retryStart.errorCode, "MATCH_ALREADY_STARTED");

    // RNG restaurado produz exatamente a mesma sequência sem repetir sorteios
    const restoredRng = createTrackedSeededRandom(loaded.rng.seed, loaded.rng.callsConsumed);
    assert.deepEqual(rollDice(3, restoredRng.next), expectedNextRoll);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
