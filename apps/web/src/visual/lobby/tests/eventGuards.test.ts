import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emitJoinPayload,
  isObjectRecord,
  isRoomCommandRejectedEvent,
  isRoomLobbyStateEvent,
  isRoomMatchStateEvent,
  isRoomSessionEvent,
} from "../adapter/eventGuards.ts";
import { createFakeSocket } from "../fixtures.ts";

describe("eventGuards — validação de payloads Socket.IO", () => {
  it("isObjectRecord distingue objetos válidos de primitivos e null", () => {
    const empty: Record<string, unknown> = {};
    assert.equal(isObjectRecord({ a: 1 }), true);
    assert.equal(isObjectRecord({}), true);
    assert.equal(isObjectRecord(null), false);
    assert.equal(isObjectRecord(empty.missing), false);
    assert.equal(isObjectRecord("texto"), false);
    assert.equal(isObjectRecord(42), false);
    assert.equal(isObjectRecord(true), false);
  });

  it("isRoomSessionEvent valida payloads completos e rejeita malformados", () => {
    assert.equal(
      isRoomSessionEvent({
        roomCode: "CINZAS",
        playerId: "p1",
        sessionToken: "tok-1",
      }),
      true,
    );

    assert.equal(isRoomSessionEvent(null), false);
    assert.equal(isRoomSessionEvent({ roomCode: "CINZAS", playerId: "p1" }), false);
    assert.equal(
      isRoomSessionEvent({ roomCode: 123, playerId: "p1", sessionToken: "tok-1" }),
      false,
    );
    assert.equal(
      isRoomSessionEvent({ roomCode: "CINZAS", playerId: null, sessionToken: "tok-1" }),
      false,
    );
  });

  it("isRoomLobbyStateEvent valida estrutura de lobby e rejeita campos ausentes ou de tipo inválido", () => {
    const valid = {
      roomCode: "CINZAS",
      hostPlayerId: "p1",
      scenarioId: "0",
      started: false,
      seats: [],
      availableCharacters: ["aldren"],
    };
    assert.equal(isRoomLobbyStateEvent(valid), true);

    assert.equal(isRoomLobbyStateEvent(null), false);
    assert.equal(isRoomLobbyStateEvent({ ...valid, started: "false" }), false);
    assert.equal(isRoomLobbyStateEvent({ ...valid, seats: "not-an-array" }), false);
    assert.equal(isRoomLobbyStateEvent({ ...valid, availableCharacters: null }), false);
    assert.equal(isRoomLobbyStateEvent({ ...valid, hostPlayerId: 99 }), false);
  });

  it("isRoomMatchStateEvent exige roomCode, revision numérica e chave state", () => {
    assert.equal(
      isRoomMatchStateEvent({
        roomCode: "CINZAS",
        revision: 3,
        state: { round: 1 },
      }),
      true,
    );
    assert.equal(
      isRoomMatchStateEvent({
        roomCode: "CINZAS",
        revision: 0,
        state: null,
      }),
      true,
    );

    const empty: Record<string, unknown> = {};
    assert.equal(isRoomMatchStateEvent(empty.missing), false);
    assert.equal(isRoomMatchStateEvent({ roomCode: "CINZAS", revision: "3", state: {} }), false);
    assert.equal(isRoomMatchStateEvent({ roomCode: "CINZAS", revision: 3 }), false);
    assert.equal(isRoomMatchStateEvent({ revision: 3, state: {} }), false);
  });

  it("isRoomCommandRejectedEvent valida code e message como strings", () => {
    assert.equal(
      isRoomCommandRejectedEvent({
        code: "NOT_YOUR_TURN",
        message: "Aguarde seu turno.",
      }),
      true,
    );
    assert.equal(
      isRoomCommandRejectedEvent({
        commandId: "cmd-1",
        code: "REVISION_MISMATCH",
        message: "Desatualizado.",
        currentRevision: 5,
      }),
      true,
    );

    assert.equal(isRoomCommandRejectedEvent(null), false);
    assert.equal(isRoomCommandRejectedEvent({ code: "ERR" }), false);
    assert.equal(isRoomCommandRejectedEvent({ message: "Erro" }), false);
    assert.equal(isRoomCommandRejectedEvent({ code: 400, message: "Erro" }), false);
  });

  it("emitJoinPayload emite room:join com o payload exato", () => {
    const socket = createFakeSocket(true);
    emitJoinPayload(socket, {
      roomCode: "TORRE",
      playerName: "Kaique",
      sessionToken: "tok-99",
    });

    assert.deepEqual(socket.emitted, [
      {
        event: "room:join",
        payload: {
          roomCode: "TORRE",
          playerName: "Kaique",
          sessionToken: "tok-99",
        },
      },
    ]);
  });
});
