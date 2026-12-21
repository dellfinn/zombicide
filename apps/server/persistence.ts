import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  deserializeMatchSnapshot,
  serializeMatchSnapshot,
  type PersistedMatchSnapshot,
} from "../../packages/engine/persistence/index.ts";
import { normalizeRoomCode, type MatchPersistenceStore } from "./persistenceTypes.ts";

export type { MatchPersistenceStore } from "./persistenceTypes.ts";
export { InMemoryMatchStore } from "./inMemoryMatchStore.ts";

function isEnoentError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

/**
 * Repositório em disco com escrita atômica (arquivo temporário + rename)
 * para persistência e retomada de partidas após reinício do servidor (C12).
 */
export class FileMatchStore implements MatchPersistenceStore {
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }

  private filePath(roomCode: string): string {
    return join(this.directory, `${normalizeRoomCode(roomCode)}.json`);
  }

  async save(snapshot: PersistedMatchSnapshot): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const target = this.filePath(snapshot.match.roomCode);
    const temp = `${target}.${Date.now()}.${Math.floor(Math.random() * 100_000)}.tmp`;
    const payload = serializeMatchSnapshot(snapshot);
    await writeFile(temp, payload, "utf8");
    await rename(temp, target);
  }

  async load(roomCode: string): Promise<PersistedMatchSnapshot | null> {
    const target = this.filePath(roomCode);
    try {
      const raw = await readFile(target, "utf8");
      return deserializeMatchSnapshot(raw);
    } catch (error) {
      if (isEnoentError(error)) {
        return null;
      }
      throw error;
    }
  }

  async delete(roomCode: string): Promise<void> {
    const target = this.filePath(roomCode);
    await rm(target, { force: true });
  }

  async listRoomCodes(): Promise<readonly string[]> {
    try {
      const entries = await readdir(this.directory);
      return entries
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.slice(0, -5))
        .toSorted();
    } catch (error) {
      if (isEnoentError(error)) {
        return [];
      }
      throw error;
    }
  }
}
