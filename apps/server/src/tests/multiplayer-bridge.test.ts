import assert from "node:assert/strict";
import test from "node:test";
import type { Server } from "socket.io";
import { InMemoryMatchStore } from "../../persistence.ts";
import { RoomManager, attachMultiplayerHandlers, type SocketIoServerLike } from "../index.ts";
import { delay, InMemorySocketServer } from "./inMemorySocket.ts";

// Verificação estática de compatibilidade entre Socket.IO Server real e attachMultiplayerHandlers
type AssertAssignable<T, _U extends T> = true;
type CheckRealSocketIoServerCompat = AssertAssignable<SocketIoServerLike, Server>;
const socketIoCompat: CheckRealSocketIoServerCompat = true;
assert.equal(socketIoCompat, true);

void test("desconexão + reconexão com sessionToken preserva assento, personagem e mão sem redistribuir cartas", async () => {
  let fakeNow = 1_700_000_000_000;
  const manager = new RoomManager({
    store: new InMemoryMatchStore(),
    now: () => fakeNow,
    idleTtlMs: 60_000,
  });

  const joinA = await manager.joinRoom({
    roomCode: "torre-oeste",
    playerName: "Ana",
    socketId: "sock-1",
  });
  const joinB = await manager.joinRoom({
    roomCode: "torre-oeste",
    playerName: "Bruno",
    socketId: "sock-2",
  });
  assert.equal(joinA.ok && joinB.ok, true);
  if (!joinA.ok || !joinB.ok) return;

  await manager.selectCharacter({
    roomCode: "torre-oeste",
    socketId: "sock-1",
    characterId: "ann",
  });
  await manager.selectCharacter({
    roomCode: "torre-oeste",
    socketId: "sock-2",
    characterId: "samson",
  });
  await manager.setReady({ roomCode: "torre-oeste", socketId: "sock-1", ready: true });
  await manager.setReady({ roomCode: "torre-oeste", socketId: "sock-2", ready: true });

  const started = await manager.startMatch({ roomCode: "torre-oeste", socketId: "sock-1" });
  assert.equal(started.ok, true);
  if (!started.ok) return;

  const initialHandA =
    started.value.matchState.state.inventories[joinA.value.session.playerId].hands;
  const initialDeckCount = started.value.matchState.state.deckRemainingCount;

  assert.ok(await manager.handleDisconnect("sock-1"));
  assert.ok(await manager.handleDisconnect("sock-2"));
  assert.equal(manager.hasRoomInMemory("torre-oeste"), true);
  assert.equal(manager.pruneIdleRooms().length, 0);

  const reconnectA = await manager.joinRoom({
    roomCode: "torre-oeste",
    playerName: "Ana",
    socketId: "sock-1-new",
    sessionToken: joinA.value.session.sessionToken,
  });
  assert.equal(reconnectA.ok, true);
  if (!reconnectA.ok) return;

  assert.equal(reconnectA.value.reconnected, true);
  assert.equal(reconnectA.value.session.playerId, joinA.value.session.playerId);
  assert.equal(
    reconnectA.value.matchState.state.seats[joinA.value.session.playerId].characterId,
    "ann",
  );
  assert.equal(
    reconnectA.value.matchState.state.seats[joinA.value.session.playerId].connected,
    true,
  );
  assert.deepEqual(
    reconnectA.value.matchState.state.inventories[joinA.value.session.playerId].hands,
    initialHandA,
  );
  assert.equal(reconnectA.value.matchState.state.deckRemainingCount, initialDeckCount);

  const intruder = await manager.joinRoom({
    roomCode: "torre-oeste",
    playerName: "Carlos",
    socketId: "sock-intruder",
  });
  assert.equal(intruder.ok, false);
  if (!intruder.ok) assert.equal(intruder.error.code, "MATCH_ALREADY_STARTED");

  await manager.handleDisconnect("sock-1-new");
  fakeNow += 120_000;
  assert.deepEqual(manager.pruneIdleRooms(), ["torre-oeste"]);
  assert.equal(manager.hasRoomInMemory("torre-oeste"), false);

  const recovered = await manager.joinRoom({
    roomCode: "torre-oeste",
    playerName: "Ana",
    socketId: "sock-1-after-ttl",
    sessionToken: joinA.value.session.sessionToken,
  });
  assert.equal(recovered.ok, true);
  if (!recovered.ok) return;
  assert.equal(recovered.value.session.playerId, joinA.value.session.playerId);
  assert.deepEqual(
    recovered.value.matchState.state.inventories[joinA.value.session.playerId].hands,
    initialHandA,
  );
});

void test("socketBridge: contrato de eventos, isolamento de terceira sala, segurança de payload e reconexão", async () => {
  const io = new InMemorySocketServer();
  const roomManager = new RoomManager({ store: new InMemoryMatchStore() });
  const detach = attachMultiplayerHandlers(io, roomManager);

  try {
    const clientA = io.connect("ws-a");
    const clientB = io.connect("ws-b");
    const clientOtherRoom = io.connect("ws-c");

    const otherSessionP = clientOtherRoom.nextSession();
    const otherMatchP = clientOtherRoom.nextMatch();
    clientOtherRoom.sendFromClient("room:join", { roomCode: "sala-isolada", playerName: "Clara" });
    await Promise.all([otherSessionP, otherMatchP]);
    const otherEventsBefore = clientOtherRoom.received.length;

    const sessionAP = clientA.nextSession();
    const lobbyAP = clientA.nextLobby();
    const matchAP = clientA.nextMatch();
    clientA.sendFromClient("room:join", { roomCode: "sala-principal", playerName: "Ana" });
    const [sessionA, , matchA] = await Promise.all([sessionAP, lobbyAP, matchAP]);

    const serializedMatch = JSON.stringify(matchA);
    assert.equal(serializedMatch.includes(sessionA.sessionToken), false);
    assert.equal(serializedMatch.includes("drawPile"), false);

    const sessionBP = clientB.nextSession();
    const lobbyBForAP = clientA.nextLobby();
    const lobbyBForBP = clientB.nextLobby();
    clientB.sendFromClient("room:join", { roomCode: "sala-principal", playerName: "Bruno" });
    const [sessionB, lobbyOnA, lobbyOnB] = await Promise.all([sessionBP, lobbyBForAP, lobbyBForBP]);
    assert.deepEqual(lobbyOnA, lobbyOnB);
    assert.equal(lobbyOnA.seats.length, 2);
    assert.equal(JSON.stringify(clientA.received).includes(sessionB.sessionToken), false);

    const p1 = clientA.nextLobby();
    clientA.sendFromClient("room:select_character", {
      roomCode: "sala-principal",
      characterId: "clovis",
    });
    await p1;

    const p2 = clientB.nextLobby();
    clientB.sendFromClient("room:select_character", {
      roomCode: "sala-principal",
      characterId: "baldric",
    });
    await p2;

    const r1 = clientA.nextLobby();
    clientA.sendFromClient("room:set_ready", { roomCode: "sala-principal", ready: true });
    await r1;

    const r2 = clientB.nextLobby();
    clientB.sendFromClient("room:set_ready", { roomCode: "sala-principal", ready: true });
    await r2;

    const startMatchAP = clientA.nextMatch();
    const startMatchBP = clientB.nextMatch();
    clientA.sendFromClient("room:start_match", { roomCode: "sala-principal" });
    const [startedA, startedB] = await Promise.all([startMatchAP, startMatchBP]);
    assert.deepEqual(startedA, startedB);
    assert.equal(startedA.state.round, 1);
    assert.equal(startedA.state.activePlayerId, sessionA.playerId);

    const rejectedP = clientB.nextRejected();
    clientB.sendFromClient("room:command", {
      roomCode: "sala-principal",
      commandId: "sock-cmd-wrong-turn",
      expectedRevision: startedA.revision,
      payload: { type: "end_turn" },
    });
    const rejected = await rejectedP;
    assert.equal(rejected.code, "OUT_OF_TURN");
    assert.equal(rejected.commandId, "sock-cmd-wrong-turn");
    assert.equal(rejected.currentRevision, startedA.revision);
    assert.equal("stack" in rejected, false);

    const malformedP = clientB.nextRejected();
    clientB.sendFromClient("room:command", {
      roomCode: "sala-principal",
      payload: "not-an-object",
    });
    assert.equal((await malformedP).code, "INVALID_PAYLOAD");

    const nextAP = clientA.nextMatch();
    const nextBP = clientB.nextMatch();
    clientA.sendFromClient("room:command", {
      roomCode: "sala-principal",
      commandId: "sock-cmd-end-a",
      expectedRevision: startedA.revision,
      payload: { type: "end_turn" },
    });
    const [nextA, nextB] = await Promise.all([nextAP, nextBP]);
    assert.deepEqual(nextA, nextB);
    assert.equal(nextA.state.activePlayerId, sessionB.playerId);

    const syncLobbyP = clientB.nextLobby();
    const syncMatchP = clientB.nextMatch();
    clientB.sendFromClient("room:request_sync", { roomCode: "sala-principal" });
    const [syncLobby, syncMatch] = await Promise.all([syncLobbyP, syncMatchP]);
    assert.equal(syncLobby.started, true);
    assert.equal(syncMatch.revision, nextA.revision);

    const handABeforeDisconnect = nextA.state.inventories[sessionA.playerId].hands;
    const discNoticeP = clientB.nextLobby();
    clientA.disconnectClient();
    const lobbyAfterDisc = await discNoticeP;
    assert.equal(
      lobbyAfterDisc.seats.find((s) => s.playerId === sessionA.playerId)?.connected,
      false,
    );

    const clientAReconnected = io.connect("ws-a-reconnected");
    const recSessionP = clientAReconnected.nextSession();
    const recMatchP = clientAReconnected.nextMatch();
    clientAReconnected.sendFromClient("room:join", {
      roomCode: "sala-principal",
      playerName: "Ana",
      sessionToken: sessionA.sessionToken,
    });
    const [recSession, recMatch] = await Promise.all([recSessionP, recMatchP]);
    assert.equal(recSession.playerId, sessionA.playerId);
    assert.deepEqual(recMatch.state.inventories[sessionA.playerId].hands, handABeforeDisconnect);

    await delay(25);
    assert.equal(clientOtherRoom.received.length, otherEventsBefore);
  } finally {
    detach();
  }
});
