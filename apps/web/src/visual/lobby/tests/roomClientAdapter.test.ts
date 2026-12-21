import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFakeSocket, createFixtureLobbyState } from "../fixtures.ts";
import { createRoomClientAdapter } from "../roomClientAdapter.ts";
import { createMemorySessionStorage, readStoredSessionToken } from "../sessionStorage.ts";
import type { RoomClientSnapshot, SocketEventListener, SocketLike } from "../types";

interface TrackedSocket extends SocketLike {
  readonly activeListeners: Map<string, Set<SocketEventListener>>;
  readonly activeIoListeners: Map<string, Set<SocketEventListener>>;
  readonly emitted: Array<{ event: string; payload: unknown }>;
  disconnectCalls: number;
  connectCalls: number;
  trigger(event: string, ...args: readonly unknown[]): void;
  triggerIo(event: string, ...args: readonly unknown[]): void;
}

function createTrackedSocket(initiallyConnected = false): TrackedSocket {
  let connected = initiallyConnected;
  const activeListeners = new Map<string, Set<SocketEventListener>>();
  const activeIoListeners = new Map<string, Set<SocketEventListener>>();
  const emitted: Array<{ event: string; payload: unknown }> = [];

  const tracked: TrackedSocket = {
    activeListeners,
    activeIoListeners,
    emitted,
    disconnectCalls: 0,
    connectCalls: 0,
    get connected(): boolean {
      return connected;
    },
    emit(event: string, payload?: unknown): void {
      emitted.push({ event, payload });
    },
    on(event: string, listener: SocketEventListener): void {
      const set = activeListeners.get(event) ?? new Set<SocketEventListener>();
      set.add(listener);
      activeListeners.set(event, set);
    },
    off(event: string, listener: SocketEventListener): void {
      activeListeners.get(event)?.delete(listener);
    },
    connect(): void {
      tracked.connectCalls += 1;
      connected = true;
      tracked.trigger("connect");
    },
    disconnect(): void {
      tracked.disconnectCalls += 1;
      connected = false;
      tracked.trigger("disconnect", "io client disconnect");
    },
    io: {
      on(event: string, listener: SocketEventListener): void {
        const set = activeIoListeners.get(event) ?? new Set<SocketEventListener>();
        set.add(listener);
        activeIoListeners.set(event, set);
      },
      off(event: string, listener: SocketEventListener): void {
        activeIoListeners.get(event)?.delete(listener);
      },
    },
    trigger(event: string, ...args: readonly unknown[]): void {
      if (event === "connect") connected = true;
      if (event === "disconnect") connected = false;
      const set = activeListeners.get(event);
      if (!set) return;
      for (const fn of Array.from(set)) {
        fn(...args);
      }
    },
    triggerIo(event: string, ...args: readonly unknown[]): void {
      const set = activeIoListeners.get(event);
      if (!set) return;
      for (const fn of Array.from(set)) {
        fn(...args);
      }
    },
  };

  return tracked;
}

describe("roomClientAdapter — ciclo completo, payloads inválidos e limpeza em dispose", () => {
  it("percorre connect (deferred join), session, lobbyState, matchState, commandRejected, reconnect e dispose sem leak", () => {
    const storage = createMemorySessionStorage();
    const socket = createTrackedSocket(false);
    const snapshots: RoomClientSnapshot[] = [];

    const adapter = createRoomClientAdapter({
      socket,
      storage,
      now: () => 1700000000000,
    });
    const unsubscribe = adapter.subscribe((snap) => {
      snapshots.push(snap);
    });

    // 1. Join com socket desconectado conecta e despacha room:join no connect
    const payload = adapter.join({ roomCode: "cinzas", playerName: "Kaique" });
    assert.deepEqual(payload, { roomCode: "CINZAS", playerName: "Kaique" });
    assert.equal(socket.connectCalls, 1);
    assert.equal(adapter.getSnapshot().status, "connected");
    assert.deepEqual(socket.emitted[0], {
      event: "room:join",
      payload: { roomCode: "CINZAS", playerName: "Kaique" },
    });

    // 2. room:session persiste token e atualiza playerId
    socket.trigger("room:session", {
      roomCode: "CINZAS",
      playerId: "p1",
      sessionToken: "tok-life",
    });
    assert.equal(readStoredSessionToken(storage, "CINZAS"), "tok-life");
    assert.equal(adapter.getSnapshot().playerId, "p1");

    // 3. room:lobby_state popula lobby e limpa isSyncing
    const lobbyState = createFixtureLobbyState({ started: false });
    socket.trigger("room:lobby_state", lobbyState);
    assert.equal(adapter.getSnapshot().lobby?.roomCode, "CINZAS");
    assert.equal(adapter.getSnapshot().startRequested, false);

    // 4. room:match_state preserva revisão monotônica (ignora regressão de revisão)
    socket.trigger("room:match_state", {
      roomCode: "CINZAS",
      revision: 5,
      state: { round: 2 },
    });
    assert.equal(adapter.getSnapshot().revision, 5);
    socket.trigger("room:match_state", {
      roomCode: "CINZAS",
      revision: 3,
      state: { round: 1 },
    });
    assert.equal(adapter.getSnapshot().revision, 5);

    // 5. room:command_rejected sem revisão à frente não dispara request_sync
    socket.emitted.length = 0;
    socket.trigger("room:command_rejected", {
      code: "INVALID_ACTION",
      message: "Ação inválida.",
      currentRevision: 5,
    });
    assert.equal(adapter.getSnapshot().lastRejected?.code, "INVALID_ACTION");
    assert.equal(socket.emitted.length, 0);

    // 6. Queda de conexão, connect_error e reconnect_attempt
    socket.trigger("disconnect", "transport close");
    assert.equal(adapter.getSnapshot().status, "reconnecting");

    socket.trigger("connect_error", new Error("offline"));
    assert.equal(adapter.getSnapshot().status, "reconnecting");

    socket.triggerIo("reconnect_attempt", 3);
    assert.equal(adapter.getSnapshot().reconnectAttempt, 3);

    socket.trigger("reconnect_attempt", "invalid");
    assert.equal(adapter.getSnapshot().reconnectAttempt, 4);

    // Reconexão reenvia room:join com token e room:request_sync
    socket.emitted.length = 0;
    socket.trigger("connect");
    assert.equal(adapter.getSnapshot().status, "connected");
    assert.equal(adapter.getSnapshot().reconnectAttempt, 0);
    assert.equal(adapter.getSnapshot().isSyncing, true);
    assert.deepEqual(socket.emitted, [
      {
        event: "room:join",
        payload: { roomCode: "CINZAS", playerName: "Kaique", sessionToken: "tok-life" },
      },
      {
        event: "room:request_sync",
        payload: { roomCode: "CINZAS" },
      },
    ]);

    // 7. Dispose remove 100% dos listeners no socket e em socket.io e desconecta
    const countBeforeDispose = snapshots.length;
    adapter.dispose();
    assert.equal(socket.disconnectCalls, 1);

    for (const [eventName, set] of socket.activeListeners.entries()) {
      assert.equal(set.size, 0, `Listener vazado em socket para evento "${eventName}"`);
    }
    for (const [eventName, set] of socket.activeIoListeners.entries()) {
      assert.equal(set.size, 0, `Listener vazado em socket.io para evento "${eventName}"`);
    }

    // Eventos posteriores não notificam mais subscribers
    socket.trigger("room:session", {
      roomCode: "OUTRA",
      playerId: "p9",
      sessionToken: "tok-9",
    });
    assert.equal(snapshots.length, countBeforeDispose);
    assert.throws(() => adapter.join({ roomCode: "CINZAS", playerName: "Kaique" }));

    unsubscribe();
  });

  it("ignora payloads malformados de servidor e limpa sessão em leave({ clearSession: true })", () => {
    const storage = createMemorySessionStorage();
    const socket = createFakeSocket(true);
    const adapter = createRoomClientAdapter({ socket, storage });

    adapter.join({ roomCode: "TORRE", playerName: "Helena" });
    socket.triggerServerEvent("room:session", {
      roomCode: "TORRE",
      playerId: "p2",
      sessionToken: "tok-helena",
    });

    // Payloads malformados não quebram nem sobrescrevem estado válido
    socket.triggerServerEvent("room:session", { invalid: true });
    socket.triggerServerEvent("room:lobby_state", { roomCode: "TORRE", started: "nope" });
    socket.triggerServerEvent("room:match_state", { roomCode: "TORRE", revision: "1" });
    socket.triggerServerEvent("room:command_rejected", { code: 500 });

    const snap = adapter.getSnapshot();
    assert.equal(snap.playerId, "p2");
    assert.equal(snap.lobby, null);
    assert.equal(snap.match, null);
    assert.equal(snap.lastRejected, null);

    // Leave voluntário com clearSession remove token do storage e volta para idle
    adapter.leave({ clearSession: true });
    assert.equal(readStoredSessionToken(storage, "TORRE"), null);
    assert.equal(adapter.getSnapshot().status, "idle");
    assert.equal(adapter.getSnapshot().roomCode, null);

    adapter.dispose();
  });

  it("define status error em connect_error antes da primeira conexão bem-sucedida", () => {
    const socket = createFakeSocket(false);
    const adapter = createRoomClientAdapter({
      socket,
      storage: createMemorySessionStorage(),
    });

    socket.triggerServerEvent("connect_error", new Error("ECONNREFUSED"));
    assert.equal(adapter.getSnapshot().status, "error");
    adapter.dispose();
  });
});
