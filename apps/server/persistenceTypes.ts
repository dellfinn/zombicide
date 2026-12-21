import type { PersistedMatchSnapshot } from "../../packages/engine/persistence/index.ts";

export interface MatchPersistenceStore {
  save(snapshot: PersistedMatchSnapshot): Promise<void>;
  load(roomCode: string): Promise<PersistedMatchSnapshot | null>;
  delete(roomCode: string): Promise<void>;
  listRoomCodes(): Promise<readonly string[]>;
}

export function normalizeRoomCode(roomCode: string): string {
  const normalized = roomCode.trim().toLowerCase();
  if (!/^[a-z0-9-]{3,32}$/.test(normalized)) {
    throw new Error(`Código de sala inválido para persistência: "${roomCode}"`);
  }
  return normalized;
}
