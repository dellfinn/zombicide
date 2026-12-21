import sirv from "sirv";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createGame, join, leave, act, snapshot, type Game } from "../../packages/engine/engine.ts";
import { RoomManager, attachMultiplayerHandlers } from "./src/index.ts";

function extractRoomName(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null || !("room" in payload)) {
    return null;
  }
  return typeof payload.room === "string" ? payload.room : null;
}

function attachLegacyHandlers(io: Server): void {
  const rooms = new Map<string, Game>();
  io.on("connection", (socket) => {
    let room = "";
    socket.on("join", (payload: unknown) => {
      const name = extractRoomName(payload);
      if (room !== "" || name === null || !/^[a-z0-9-]{3,32}$/i.test(name)) {
        socket.emit("denied", "Sala inválida ou já conectada");
        return;
      }
      const key = "game:" + name.toLowerCase();
      const game = rooms.get(key) ?? createGame();
      try {
        join(game, socket.id);
      } catch (error) {
        socket.emit("denied", error instanceof Error ? error.message : String(error));
        return;
      }
      rooms.set(key, game);
      room = key;
      void socket.join(room);
      io.to(room).emit("state", snapshot(game));
    });
    socket.on("action", (payload: unknown) => {
      const game = rooms.get(room);
      if (!game) {
        socket.emit("denied", "Entre em uma sala");
        return;
      }
      try {
        act(game, socket.id, payload);
      } catch (error) {
        socket.emit("denied", error instanceof Error ? error.message : String(error));
        socket.emit("state", snapshot(game));
        return;
      }
      io.to(room).emit("state", snapshot(game));
    });
    socket.on("disconnect", () => {
      const game = rooms.get(room);
      if (!game) return;
      leave(game, socket.id);
      if (game.players.length === 0) rooms.delete(room);
      else io.to(room).emit("state", snapshot(game));
    });
  });
}

export function createHost() {
  const webDist = process.env.WEB_DIST;
  const assets = webDist !== undefined && webDist !== "" ? sirv(webDist, { single: true }) : null;
  const http = createServer((req, res) => {
    if (req.url !== "/health") {
      if (assets) {
        assets(req, res);
        return;
      }
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
  });
  const io = new Server(http, {
    cors: { origin: process.env.WEB_ORIGIN ?? "http://localhost:5173" },
    maxHttpBufferSize: 16_384,
  });

  // Novo gerenciador autoritativo de salas, sessões persistentes e partidas completas (C05 / C12)
  const roomManager = new RoomManager();
  attachMultiplayerHandlers(io, roomManager);

  // Compatibilidade preservada com o protocolo legado usado em server.test.ts
  attachLegacyHandlers(io);

  return { http, io, roomManager };
}
