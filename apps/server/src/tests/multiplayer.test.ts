import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryMatchStore } from "../../persistence.ts";
import { RoomManager } from "../index.ts";

void test("lobby completo, seleção exclusiva de personagem/cenário, prontidão e início único (C05)", async () => {
  const manager = new RoomManager({ store: new InMemoryMatchStore() });

  const joinA = await manager.joinRoom({
    roomCode: "Ponte-Norte",
    playerName: "Ana",
    socketId: "sock-a",
  });
  assert.equal(joinA.ok, true);
  if (!joinA.ok) return;

  const joinB = await manager.joinRoom({
    roomCode: "ponte-norte",
    playerName: "Bruno",
    socketId: "sock-b",
  });
  assert.equal(joinB.ok, true);
  if (!joinB.ok) return;

  assert.equal(joinB.value.lobbyState.hostPlayerId, joinA.value.session.playerId);
  assert.equal(joinB.value.lobbyState.seats.length, 2);

  // Escolha exclusiva de personagens
  const pickA = await manager.selectCharacter({
    roomCode: "ponte-norte",
    socketId: "sock-a",
    characterId: "clovis",
  });
  assert.equal(pickA.ok, true);

  const duplicatePickB = await manager.selectCharacter({
    roomCode: "ponte-norte",
    socketId: "sock-b",
    characterId: "clovis",
  });
  assert.equal(duplicatePickB.ok, false);
  if (!duplicatePickB.ok) {
    assert.equal(duplicatePickB.error.code, "CHARACTER_UNAVAILABLE");
  }

  const pickB = await manager.selectCharacter({
    roomCode: "ponte-norte",
    socketId: "sock-b",
    characterId: "nelly",
  });
  assert.equal(pickB.ok, true);
  if (!pickB.ok) return;
  assert.equal(pickB.value.lobbyState.availableCharacters.includes("clovis"), false);
  assert.equal(pickB.value.lobbyState.availableCharacters.includes("nelly"), false);

  // Seleção de cenário apenas pelo anfitrião e faixa 0–10
  const scenarioByGuest = await manager.selectScenario({
    roomCode: "ponte-norte",
    socketId: "sock-b",
    scenarioId: "2",
  });
  assert.equal(scenarioByGuest.ok, false);
  if (!scenarioByGuest.ok) assert.equal(scenarioByGuest.error.code, "NOT_HOST");

  const invalidScenario = await manager.selectScenario({
    roomCode: "ponte-norte",
    socketId: "sock-a",
    scenarioId: "99",
  });
  assert.equal(invalidScenario.ok, false);
  if (!invalidScenario.ok) assert.equal(invalidScenario.error.code, "INVALID_SCENARIO");

  const quest10Ok = await manager.selectScenario({
    roomCode: "ponte-norte",
    socketId: "sock-a",
    scenarioId: "10",
  });
  assert.equal(quest10Ok.ok, true);
  if (!quest10Ok.ok) return;
  assert.equal(quest10Ok.value.lobbyState.scenarioId, "10");

  const scenarioOk = await manager.selectScenario({
    roomCode: "ponte-norte",
    socketId: "sock-a",
    scenarioId: "2",
  });
  assert.equal(scenarioOk.ok, true);
  if (!scenarioOk.ok) return;
  assert.equal(scenarioOk.value.lobbyState.scenarioId, "2");

  // Não inicia antes de todos marcarem pronto
  const earlyStart = await manager.startMatch({ roomCode: "ponte-norte", socketId: "sock-a" });
  assert.equal(earlyStart.ok, false);
  if (!earlyStart.ok) assert.equal(earlyStart.error.code, "NOT_ALL_READY");

  assert.equal(
    (await manager.setReady({ roomCode: "ponte-norte", socketId: "sock-a", ready: true })).ok,
    true,
  );
  assert.equal(
    (await manager.setReady({ roomCode: "ponte-norte", socketId: "sock-b", ready: true })).ok,
    true,
  );

  // Início único
  const started = await manager.startMatch({ roomCode: "ponte-norte", socketId: "sock-a" });
  assert.equal(started.ok, true);
  if (!started.ok) return;

  const { matchState } = started.value;
  assert.equal(matchState.state.started, true);
  assert.equal(matchState.state.round, 1);
  assert.equal(matchState.state.activePlayerId, joinA.value.session.playerId);

  const handA = matchState.state.inventories[joinA.value.session.playerId].hands;
  const handB = matchState.state.inventories[joinB.value.session.playerId].hands;
  assert.equal(handA.length, 2);
  assert.equal(handB.length, 2);
  const allIds = new Set([...handA, ...handB].map((item) => item.instanceId));
  assert.equal(allIds.size, 4);

  // Repetir início é rejeitado sem reembaralhar nem alterar revisão
  const revBefore = matchState.revision;
  const secondStart = await manager.startMatch({ roomCode: "ponte-norte", socketId: "sock-a" });
  assert.equal(secondStart.ok, false);
  if (!secondStart.ok) {
    assert.equal(secondStart.error.code, "MATCH_ALREADY_STARTED");
    assert.equal(secondStart.error.currentRevision, revBefore);
  }

  const syncAfter = await manager.requestSync({ roomCode: "ponte-norte", socketId: "sock-b" });
  assert.equal(syncAfter.ok, true);
  if (!syncAfter.ok) return;
  assert.equal(syncAfter.value.matchState.revision, revBefore);
  assert.deepEqual(
    syncAfter.value.matchState.state.inventories[joinA.value.session.playerId].hands,
    handA,
  );
});

void test("fora de turno, revisão obsoleta, idempotência por commandId e conflito de payload", async () => {
  const manager = new RoomManager({ store: new InMemoryMatchStore() });

  const joinA = await manager.joinRoom({
    roomCode: "sala-cmd",
    playerName: "Ana",
    socketId: "s-a",
  });
  const joinB = await manager.joinRoom({
    roomCode: "sala-cmd",
    playerName: "Bruno",
    socketId: "s-b",
  });
  assert.equal(joinA.ok && joinB.ok, true);
  if (!joinA.ok || !joinB.ok) return;

  await manager.setReady({ roomCode: "sala-cmd", socketId: "s-a", ready: true });
  await manager.setReady({ roomCode: "sala-cmd", socketId: "s-b", ready: true });
  const startRes = await manager.startMatch({ roomCode: "sala-cmd", socketId: "s-a" });
  assert.equal(startRes.ok, true);
  if (!startRes.ok) return;

  const startRev = startRes.value.matchState.revision;

  // 1. Comando fora de turno (Bruno tenta agir no turno de Ana) não altera revisão
  const outOfTurn = await manager.executeCommand({
    roomCode: "sala-cmd",
    socketId: "s-b",
    commandId: "cmd-b-early",
    expectedRevision: startRev,
    payload: { type: "end_turn" },
  });
  assert.equal(outOfTurn.ok, false);
  if (!outOfTurn.ok) {
    assert.equal(outOfTurn.error.code, "OUT_OF_TURN");
    assert.equal(outOfTurn.error.currentRevision, startRev);
  }

  // 2. Revisão obsoleta é rejeitada com STALE_REVISION
  const stale = await manager.executeCommand({
    roomCode: "sala-cmd",
    socketId: "s-a",
    commandId: "cmd-stale",
    expectedRevision: startRev - 1,
    payload: { type: "search" },
  });
  assert.equal(stale.ok, false);
  if (!stale.ok) {
    assert.equal(stale.error.code, "STALE_REVISION");
    assert.equal(stale.error.currentRevision, startRev);
  }

  // 3. Comando válido (search) avança revisão e compra 1 carta
  const deckBefore = startRes.value.matchState.state.deckRemainingCount;
  const search1 = await manager.executeCommand({
    roomCode: "sala-cmd",
    socketId: "s-a",
    commandId: "cmd-search-1",
    expectedRevision: startRev,
    payload: { type: "search", preferSlot: "backpack" },
  });
  assert.equal(search1.ok, true);
  if (!search1.ok) return;
  assert.equal(search1.value.idempotentReplay, false);
  assert.equal(search1.value.matchState.revision, startRev + 1);
  assert.equal(search1.value.matchState.state.deckRemainingCount, deckBefore - 1);

  // 4. Reenvio do mesmo commandId com o mesmo payload é idempotente
  const searchReplay = await manager.executeCommand({
    roomCode: "sala-cmd",
    socketId: "s-a",
    commandId: "cmd-search-1",
    expectedRevision: startRev,
    payload: { preferSlot: "backpack", type: "search" },
  });
  assert.equal(searchReplay.ok, true);
  if (!searchReplay.ok) return;
  assert.equal(searchReplay.value.idempotentReplay, true);
  assert.equal(searchReplay.value.matchState.revision, startRev + 1);
  assert.equal(searchReplay.value.matchState.state.deckRemainingCount, deckBefore - 1);

  // 5. Mesmo commandId com payload diferente é rejeitado com COMMAND_ID_CONFLICT
  const conflict = await manager.executeCommand({
    roomCode: "sala-cmd",
    socketId: "s-a",
    commandId: "cmd-search-1",
    expectedRevision: startRev + 1,
    payload: { type: "end_turn" },
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) {
    assert.equal(conflict.error.code, "COMMAND_ID_CONFLICT");
    assert.equal(conflict.error.currentRevision, startRev + 1);
  }
});
