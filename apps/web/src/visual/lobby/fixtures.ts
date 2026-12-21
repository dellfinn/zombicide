import type { LobbySeat, RoomLobbyStateEvent, SocketEventListener, SocketLike } from "./types";

export interface FakeSocketRecord {
  readonly event: string;
  readonly payload: unknown;
}

export interface FakeSocket extends SocketLike {
  readonly emitted: readonly FakeSocketRecord[];
  connectCalls: number;
  disconnectCalls: number;
  setConnected(value: boolean): void;
  triggerServerEvent(event: string, ...args: readonly unknown[]): void;
  triggerIoEvent(event: string, ...args: readonly unknown[]): void;
  clearEmitted(): void;
}

function addSocketListener(
  map: Map<string, Set<SocketEventListener>>,
  event: string,
  listener: SocketEventListener,
): void {
  const set = map.get(event) ?? new Set<SocketEventListener>();
  set.add(listener);
  map.set(event, set);
}

function removeSocketListener(
  map: Map<string, Set<SocketEventListener>>,
  event: string,
  listener: SocketEventListener,
): void {
  map.get(event)?.delete(listener);
}

function triggerSocketListeners(
  map: Map<string, Set<SocketEventListener>>,
  event: string,
  args: readonly unknown[],
): void {
  const handlers = map.get(event);
  if (!handlers) {
    return;
  }
  for (const handler of Array.from(handlers)) {
    handler(...args);
  }
}

export function createFakeSocket(initiallyConnected = true): FakeSocket {
  let connected = initiallyConnected;
  const emitted: FakeSocketRecord[] = [];
  const socketListeners = new Map<string, Set<SocketEventListener>>();
  const ioListeners = new Map<string, Set<SocketEventListener>>();

  const fake: FakeSocket = {
    get connected(): boolean {
      return connected;
    },
    emitted,
    connectCalls: 0,
    disconnectCalls: 0,
    emit(event: string, payload?: unknown): void {
      emitted.push({ event, payload });
    },
    on(event: string, listener: SocketEventListener): void {
      addSocketListener(socketListeners, event, listener);
    },
    off(event: string, listener: SocketEventListener): void {
      removeSocketListener(socketListeners, event, listener);
    },
    connect(): void {
      fake.connectCalls += 1;
      connected = true;
      triggerSocketListeners(socketListeners, "connect", []);
    },
    disconnect(): void {
      fake.disconnectCalls += 1;
      connected = false;
      triggerSocketListeners(socketListeners, "disconnect", ["io client disconnect"]);
    },
    io: {
      on(event: string, listener: SocketEventListener): void {
        addSocketListener(ioListeners, event, listener);
      },
      off(event: string, listener: SocketEventListener): void {
        removeSocketListener(ioListeners, event, listener);
      },
    },
    setConnected(value: boolean): void {
      connected = value;
    },
    triggerServerEvent(event: string, ...args: readonly unknown[]): void {
      if (event === "connect") {
        connected = true;
      } else if (event === "disconnect") {
        connected = false;
      }
      triggerSocketListeners(socketListeners, event, args);
    },
    triggerIoEvent(event: string, ...args: readonly unknown[]): void {
      triggerSocketListeners(ioListeners, event, args);
    },
    clearEmitted(): void {
      emitted.length = 0;
    },
  };

  return fake;
}

export function createFixtureSeats(): readonly LobbySeat[] {
  return [
    {
      playerId: "p1",
      playerName: "Kaique",
      characterId: "aldren",
      ready: true,
      connected: true,
    },
    {
      playerId: "p2",
      playerName: "Helena",
      characterId: "liria",
      ready: false,
      connected: true,
    },
  ];
}

export function createFixtureLobbyState(
  overrides: Partial<RoomLobbyStateEvent> = {},
): RoomLobbyStateEvent {
  return {
    roomCode: "CINZAS",
    hostPlayerId: "p1",
    scenarioId: "4",
    started: false,
    seats: createFixtureSeats(),
    availableCharacters: ["aldren", "liria", "baldric", "clovis", "nelia", "samson"],
    ...overrides,
  };
}
