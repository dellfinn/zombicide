import {
  deserializeMatchSnapshot,
  serializeMatchSnapshot,
  type PersistedMatchSnapshot,
} from "../../packages/engine/persistence/index.ts";
import { normalizeRoomCode, type MatchPersistenceStore } from "./persistenceTypes.ts";

export class InMemoryMatchStore implements MatchPersistenceStore {
  private readonly snapshots = new Map<string, string>();

  save(snapshot: PersistedMatchSnapshot): Promise<void> {
    const key = normalizeRoomCode(snapshot.match.roomCode);
    this.snapshots.set(key, serializeMatchSnapshot(snapshot));
    return Promise.resolve();
  }

  load(roomCode: string): Promise<PersistedMatchSnapshot | null> {
    const key = normalizeRoomCode(roomCode);
    const raw = this.snapshots.get(key);
    return Promise.resolve(raw !== undefined && raw !== "" ? deserializeMatchSnapshot(raw) : null);
  }

  delete(roomCode: string): Promise<void> {
    const key = normalizeRoomCode(roomCode);
    this.snapshots.delete(key);
    return Promise.resolve();
  }

  listRoomCodes(): Promise<readonly string[]> {
    return Promise.resolve([...this.snapshots.keys()].toSorted());
  }
}
