import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoomClientAdapter } from "./roomClientAdapter";
import type {
  CreateRoomClientAdapterOptions,
  RoomClientAdapter,
  RoomClientSnapshot,
} from "./types";

export interface UseLobbyRoomResult {
  readonly adapter: RoomClientAdapter;
  readonly snapshot: RoomClientSnapshot;
}

export function useLobbyRoom(options?: CreateRoomClientAdapterOptions): UseLobbyRoomResult {
  const [adapter] = useState<RoomClientAdapter>(() => createRoomClientAdapter(options));

  useEffect(() => {
    return () => {
      adapter.dispose();
    };
  }, [adapter]);

  const snapshot = useSyncExternalStore(
    (listener) => adapter.subscribe(listener),
    () => adapter.getSnapshot(),
    () => adapter.getSnapshot(),
  );

  return {
    adapter,
    snapshot,
  };
}
