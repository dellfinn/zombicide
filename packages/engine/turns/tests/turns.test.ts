import test from "node:test";
import assert from "node:assert/strict";
import { createEquipmentDeck, type ItemDefinition } from "../../equipment/index.ts";
import { checkInventoryConservation } from "../../inventory/index.ts";
import { createSeededRandom } from "../../random/index.ts";
import {
  advanceToNextRound,
  completeEnemyPhase,
  createTurnMatch,
  disconnectSeat,
  endPlayerTurn,
  finishMatch,
  joinSeat,
  setSeatReady,
  startMatch,
} from "../index.ts";

const ITEMS: readonly ItemDefinition[] = [
  { id: "sword", name: "Espada", category: "weapon", handsRequired: 1 },
  { id: "torch", name: "Tocha", category: "utility", handsRequired: 1 },
  { id: "bow", name: "Arco", category: "weapon", handsRequired: 1 },
];

void test("C04/C05: dois participantes recebem exemplares distintos, repetir início não redistribui e catálogo conserva total", () => {
  const deck = createEquipmentDeck(ITEMS.map((definition) => ({ definition, copies: 4 })));
  let state = createTurnMatch({
    matchId: "m1",
    roomCode: "ponte",
    scenarioId: "scenario-1-beacon-exit",
    deck,
  });

  state = joinSeat(state, { sessionId: "sess-a", displayName: "Alice", characterId: "ann" }).state;
  state = joinSeat(state, { sessionId: "sess-b", displayName: "Bob", characterId: "silas" }).state;
  state = setSeatReady(state, "sess-a", true).state;
  state = setSeatReady(state, "sess-b", true).state;

  const started = startMatch(state, createSeededRandom(123), { requireAllReady: true });
  assert.equal(started.ok, true);
  assert.equal(started.state.phase, "player_turn");
  assert.equal(started.state.round, 1);
  assert.equal(started.state.activeSessionId, "sess-a");

  const handA = started.state.inventories["sess-a"].hands.map((i) => i.instanceId);
  const handB = started.state.inventories["sess-b"].hands.map((i) => i.instanceId);
  assert.equal(handA.length, 2);
  assert.equal(handB.length, 2);
  assert.equal(new Set([...handA, ...handB]).size, 4);

  // Repetir início não redistribui cartas nem altera revisão
  const secondStart = startMatch(started.state, createSeededRandom(999));
  assert.equal(secondStart.ok, false);
  assert.equal(secondStart.errorCode, "MATCH_ALREADY_STARTED");
  assert.deepEqual(secondStart.state, started.state);

  // Reconexão por sessionId preserva assento sem redistribuir cartas
  const disc = disconnectSeat(started.state, "sess-b").state;
  assert.equal(disc.seats["sess-b"].connected, false);
  const recon = joinSeat(disc, { sessionId: "sess-b", displayName: "Bob" });
  assert.equal(recon.ok, true);
  assert.equal(recon.state.seats["sess-b"].connected, true);
  assert.deepEqual(
    recon.state.inventories["sess-b"].hands.map((i) => i.instanceId),
    handB,
  );

  // Conservação total do catálogo (12 exemplares)
  const conservation = checkInventoryConservation(
    recon.state.deck,
    Object.values(recon.state.inventories),
    12,
  );
  assert.equal(conservation.valid, true);
});

void test("C05: máquina de fases alterna turnos, recusa fora do turno e bloqueia após encerramento", () => {
  const deck = createEquipmentDeck(ITEMS.map((definition) => ({ definition, copies: 2 })));
  let state = createTurnMatch({
    matchId: "m2",
    roomCode: "torre",
    scenarioId: "scenario-1-beacon-exit",
    deck,
  });
  state = joinSeat(state, { sessionId: "s1", displayName: "A" }).state;
  state = joinSeat(state, { sessionId: "s2", displayName: "B" }).state;
  state = startMatch(state, createSeededRandom(7)).state;

  // Fora do turno não altera revisão
  const outOfTurn = endPlayerTurn(state, "s2");
  assert.equal(outOfTurn.ok, false);
  assert.equal(outOfTurn.errorCode, "OUT_OF_TURN");
  assert.equal(outOfTurn.state.revision, state.revision);

  // s1 encerra -> passa para s2 -> s2 encerra -> enemy_turn -> round_end -> rodada 2
  state = endPlayerTurn(state, "s1").state;
  assert.equal(state.activeSessionId, "s2");
  state = endPlayerTurn(state, "s2").state;
  assert.equal(state.phase, "enemy_turn");
  state = completeEnemyPhase(state).state;
  assert.equal(state.phase, "round_end");
  state = advanceToNextRound(state).state;
  assert.equal(state.phase, "player_turn");
  assert.equal(state.round, 2);
  assert.equal(state.activeSessionId, "s1");

  // Encerramento bloqueia ações futuras
  const ended = finishMatch(state).state;
  assert.equal(ended.phase, "ended");
  const afterEnd = endPlayerTurn(ended, "s1");
  assert.equal(afterEnd.ok, false);
  assert.equal(afterEnd.errorCode, "MATCH_ALREADY_ENDED");
});
