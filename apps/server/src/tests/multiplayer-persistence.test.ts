import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { FileMatchStore } from "../../persistence.ts";
import { RoomManager } from "../index.ts";

void test("C12: reinício de instância do RoomManager sobre FileMatchStore restaura revisão, rodada, inventários e RNG", async () => {
  const dir = await mkdtemp(join(tmpdir(), "vigilia-mp-c12-"));
  try {
    const manager1 = new RoomManager({ store: new FileMatchStore(dir) });
    const joinA = await manager1.joinRoom({
      roomCode: "cripta-01",
      playerName: "Ana",
      socketId: "a1",
    });
    const joinB = await manager1.joinRoom({
      roomCode: "cripta-01",
      playerName: "Bruno",
      socketId: "b1",
    });
    assert.equal(joinA.ok && joinB.ok, true);
    if (!joinA.ok || !joinB.ok) return;

    await manager1.selectScenario({ roomCode: "cripta-01", socketId: "a1", scenarioId: "3" });
    await manager1.selectCharacter({
      roomCode: "cripta-01",
      socketId: "a1",
      characterId: "clovis",
    });
    await manager1.selectCharacter({ roomCode: "cripta-01", socketId: "b1", characterId: "silas" });
    await manager1.setReady({ roomCode: "cripta-01", socketId: "a1", ready: true });
    await manager1.setReady({ roomCode: "cripta-01", socketId: "b1", ready: true });

    const startRes = await manager1.startMatch({ roomCode: "cripta-01", socketId: "a1" });
    assert.equal(startRes.ok, true);
    if (!startRes.ok) return;

    const searchRes = await manager1.executeCommand({
      roomCode: "cripta-01",
      socketId: "a1",
      commandId: "cmd-1",
      expectedRevision: startRes.value.matchState.revision,
      payload: { type: "search" },
    });
    assert.equal(searchRes.ok, true);
    if (!searchRes.ok) return;

    const endTurnRes = await manager1.executeCommand({
      roomCode: "cripta-01",
      socketId: "a1",
      commandId: "cmd-2",
      expectedRevision: searchRes.value.matchState.revision,
      payload: { type: "end_turn" },
    });
    assert.equal(endTurnRes.ok, true);
    if (!endTurnRes.ok) return;

    const stateBeforeRestart = endTurnRes.value.matchState;
    const manager2 = new RoomManager({ store: new FileMatchStore(dir) });

    const restoredState = await manager2.getPersistedMatchState("cripta-01");
    assert.ok(restoredState);
    assert.equal(restoredState.revision, stateBeforeRestart.revision);
    assert.equal(restoredState.state.round, stateBeforeRestart.state.round);
    assert.equal(restoredState.state.scenarioId, "3");
    assert.equal(restoredState.state.activePlayerId, joinB.value.session.playerId);
    assert.equal(
      restoredState.state.deckRemainingCount,
      stateBeforeRestart.state.deckRemainingCount,
    );
    assert.deepEqual(restoredState.state.inventories, stateBeforeRestart.state.inventories);
    assert.deepEqual(restoredState.state.reservesByType, stateBeforeRestart.state.reservesByType);

    const rejoinB = await manager2.joinRoom({
      roomCode: "cripta-01",
      playerName: "Bruno",
      socketId: "b2-reconnected",
      sessionToken: joinB.value.session.sessionToken,
    });
    assert.equal(rejoinB.ok, true);
    if (!rejoinB.ok) return;
    assert.equal(rejoinB.value.reconnected, true);
    assert.equal(rejoinB.value.session.playerId, joinB.value.session.playerId);

    const brunoEnd = await manager2.executeCommand({
      roomCode: "cripta-01",
      socketId: "b2-reconnected",
      commandId: "cmd-3",
      expectedRevision: rejoinB.value.matchState.revision,
      payload: { type: "end_turn" },
    });
    assert.equal(brunoEnd.ok, true);
    if (!brunoEnd.ok) return;
    assert.equal(brunoEnd.value.matchState.state.phase, "enemy_turn");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
