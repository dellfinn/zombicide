import { io } from "socket.io-client";
import type { SocketLike } from "../visual/lobby";

export function createLobbySocket(): SocketLike {
  const raw = io();
  return {
    get connected() {
      return raw.connected;
    },
    emit(event, payload) {
      raw.emit(event, payload);
    },
    on(event, listener) {
      raw.on(event, listener);
    },
    off(event, listener) {
      raw.off(event, listener);
    },
    connect() {
      raw.connect();
    },
    disconnect() {
      raw.disconnect();
    },
    io: {
      on(event, listener) {
        if (event === "reconnect_attempt") {
          raw.io.on("reconnect_attempt", listener);
        }
      },
      off(event, listener) {
        if (event === "reconnect_attempt") {
          raw.io.off("reconnect_attempt", listener);
        }
      },
    },
  };
}
