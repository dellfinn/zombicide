import type {
  RoomCommandRejectedMessage,
  RoomLobbyStateMessage,
  RoomMatchStateMessage,
  RoomSessionMessage,
  SocketIoEmitterLike,
  SocketIoServerLike,
  SocketIoSocketLike,
} from "../index.ts";

export interface InMemorySocket extends SocketIoSocketLike {
  readonly rooms: Set<string>;
  readonly received: Array<{ readonly event: string; readonly payload: unknown }>;
  sendFromClient(event: string, payload: unknown): void;
  disconnectClient(): void;
  nextEvent<T>(event: string, guard: (v: unknown) => v is T, timeoutMs?: number): Promise<T>;
  nextSession(): Promise<RoomSessionMessage>;
  nextLobby(): Promise<RoomLobbyStateMessage>;
  nextMatch(): Promise<RoomMatchStateMessage>;
  nextRejected(): Promise<RoomCommandRejectedMessage>;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isSession = (v: unknown): v is RoomSessionMessage =>
  isObj(v) && typeof v.sessionToken === "string";
const isLobby = (v: unknown): v is RoomLobbyStateMessage => isObj(v) && Array.isArray(v.seats);
const isMatch = (v: unknown): v is RoomMatchStateMessage =>
  isObj(v) && typeof v.revision === "number";
const isRejected = (v: unknown): v is RoomCommandRejectedMessage =>
  isObj(v) && typeof v.code === "string";

function waitForEvent<T>(
  id: string,
  clientWaiters: Map<string, Set<(payload: unknown) => void>>,
  event: string,
  guard: (v: unknown) => v is T,
  timeoutMs = 2000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      clientWaiters.get(event)?.delete(onData);
      reject(new Error(`Timeout aguardando evento "${event}" no socket "${id}"`));
    }, timeoutMs);

    const onData = (payload: unknown) => {
      clearTimeout(timer);
      clientWaiters.get(event)?.delete(onData);
      if (!guard(payload)) {
        reject(new Error(`Payload inesperado no evento "${event}"`));
        return;
      }
      resolve(payload);
    };

    let set = clientWaiters.get(event);
    if (!set) {
      set = new Set();
      clientWaiters.set(event, set);
    }
    set.add(onData);
  });
}

function createInMemorySocket(id: string, server: InMemorySocketServer): InMemorySocket {
  const rooms = new Set<string>();
  const received: Array<{ readonly event: string; readonly payload: unknown }> = [];
  const serverHandlers = new Map<string, Set<(...args: unknown[]) => void>>();
  const clientWaiters = new Map<string, Set<(payload: unknown) => void>>();

  const socket: InMemorySocket = {
    id,
    rooms,
    received,
    on(event: string, listener: (...args: unknown[]) => void): void {
      const set = serverHandlers.get(event) ?? new Set();
      set.add(listener);
      serverHandlers.set(event, set);
    },
    emit(event: string, ...args: unknown[]): void {
      const payload = args[0];
      received.push({ event, payload });
      const waiters = clientWaiters.get(event);
      if (!waiters) return;
      for (const waiter of Array.from(waiters)) waiter(payload);
    },
    join(room: string): void {
      rooms.add(room);
      server.addToRoom(room, socket);
    },
    leave(room: string): void {
      rooms.delete(room);
      server.removeFromRoom(room, socket);
    },
    sendFromClient(event: string, payload: unknown): void {
      for (const handler of serverHandlers.get(event) ?? []) handler(payload);
    },
    disconnectClient(): void {
      for (const room of Array.from(rooms)) void socket.leave(room);
      for (const handler of serverHandlers.get("disconnect") ?? []) handler();
    },
    nextEvent: (event, guard, timeoutMs) =>
      waitForEvent(id, clientWaiters, event, guard, timeoutMs),
    nextSession: () => waitForEvent(id, clientWaiters, "room:session", isSession),
    nextLobby: () => waitForEvent(id, clientWaiters, "room:lobby_state", isLobby),
    nextMatch: () => waitForEvent(id, clientWaiters, "room:match_state", isMatch),
    nextRejected: () => waitForEvent(id, clientWaiters, "room:command_rejected", isRejected),
  };
  return socket;
}

export class InMemorySocketServer implements SocketIoServerLike {
  private readonly listeners = new Set<(socket: SocketIoSocketLike) => void>();
  private readonly rooms = new Map<string, Set<InMemorySocket>>();

  on(event: "connection", listener: (socket: SocketIoSocketLike) => void): void {
    if (event === "connection") this.listeners.add(listener);
  }

  off(event: "connection", listener: (socket: SocketIoSocketLike) => void): void {
    if (event === "connection") this.listeners.delete(listener);
  }

  addToRoom(room: string, socket: InMemorySocket): void {
    const set = this.rooms.get(room) ?? new Set();
    set.add(socket);
    this.rooms.set(room, set);
  }

  removeFromRoom(room: string, socket: InMemorySocket): void {
    const set = this.rooms.get(room);
    if (!set) return;
    set.delete(socket);
    if (set.size === 0) this.rooms.delete(room);
  }

  to(room: string): SocketIoEmitterLike {
    const targets = [...(this.rooms.get(room) ?? [])];
    return {
      emit: (event: string, ...args: unknown[]) => {
        for (const target of targets) target.emit(event, ...args);
      },
    };
  }

  connect(socketId: string): InMemorySocket {
    const socket = createInMemorySocket(socketId, this);
    for (const listener of this.listeners) listener(socket);
    return socket;
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}
