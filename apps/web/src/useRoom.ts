import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

type Snapshot = {
  players: { id: string; hand: string[] }[];
  active: string;
  revision: number;
  remaining: number;
  drawn: boolean;
};

export function useRoom() {
  const socket = useRef<Socket | null>(null);
  const [socketId, setSocketId] = useState<string | undefined>();
  const [state, setState] = useState<Snapshot>();
  useEffect(() => {
    const salaParam = new URLSearchParams(location.search).get("sala");
    const room = salaParam !== null && salaParam !== "" ? salaParam : "cinzas";
    const client = io();
    socket.current = client;
    client.on("connect", () => {
      setSocketId(client.id);
      client.emit("join", { room });
    });
    client.on("state", setState);
    client.on("disconnect", () => {
      setSocketId(undefined);
      setState(undefined);
    });
    client.on("denied", (message) => {
      console.warn(message);
    });
    return () => {
      client.disconnect();
    };
  }, []);
  const active = !!state && state.active === socketId;
  function action(type: "draw" | "end") {
    if (active) socket.current?.emit("action", { type, revision: state.revision });
  }
  return {
    active,
    drawn: state?.drawn,
    online: !!state,
    hand: state?.players.find((p) => p.id === socketId)?.hand ?? [],
    remaining: state?.remaining ?? 0,
    draw: () => {
      action("draw");
    },
    end: () => {
      action("end");
    },
  };
}
