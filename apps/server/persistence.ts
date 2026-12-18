import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  deserializeMatchSnapshot,
  serializeMatchSnapshot,
  type PersistedMatchSnapshot,
} from '../../packages/engine/persistence/index.ts'

export interface MatchPersistenceStore {
  save(snapshot: PersistedMatchSnapshot): Promise<void>
  load(roomCode: string): Promise<PersistedMatchSnapshot | null>
  delete(roomCode: string): Promise<void>
  listRoomCodes(): Promise<readonly string[]>
}

function normalizeRoomCode(roomCode: string): string {
  const normalized = roomCode.trim().toLowerCase()
  if (!/^[a-z0-9-]{3,32}$/.test(normalized)) {
    throw new Error(`Código de sala inválido para persistência: "${roomCode}"`)
  }
  return normalized
}

export class InMemoryMatchStore implements MatchPersistenceStore {
  private readonly snapshots = new Map<string, string>()

  async save(snapshot: PersistedMatchSnapshot): Promise<void> {
    const key = normalizeRoomCode(snapshot.match.roomCode)
    this.snapshots.set(key, serializeMatchSnapshot(snapshot))
  }

  async load(roomCode: string): Promise<PersistedMatchSnapshot | null> {
    const key = normalizeRoomCode(roomCode)
    const raw = this.snapshots.get(key)
    return raw ? deserializeMatchSnapshot(raw) : null
  }

  async delete(roomCode: string): Promise<void> {
    const key = normalizeRoomCode(roomCode)
    this.snapshots.delete(key)
  }

  async listRoomCodes(): Promise<readonly string[]> {
    return [...this.snapshots.keys()].sort()
  }
}

/**
 * Repositório em disco com escrita atômica (arquivo temporário + rename)
 * para persistência e retomada de partidas após reinício do servidor (C12).
 */
export class FileMatchStore implements MatchPersistenceStore {
  private readonly directory: string

  constructor(directory: string) {
    this.directory = directory
  }

  private filePath(roomCode: string): string {
    return join(this.directory, `${normalizeRoomCode(roomCode)}.json`)
  }

  async save(snapshot: PersistedMatchSnapshot): Promise<void> {
    await mkdir(this.directory, { recursive: true })
    const target = this.filePath(snapshot.match.roomCode)
    const temp = `${target}.${Date.now()}.${Math.floor(Math.random() * 100000)}.tmp`
    const payload = serializeMatchSnapshot(snapshot)
    await writeFile(temp, payload, 'utf8')
    await rename(temp, target)
  }

  async load(roomCode: string): Promise<PersistedMatchSnapshot | null> {
    const target = this.filePath(roomCode)
    try {
      const raw = await readFile(target, 'utf8')
      return deserializeMatchSnapshot(raw)
    } catch (error) {
      if ((error as { code?: string }).code === 'ENOENT') {
        return null
      }
      throw error
    }
  }

  async delete(roomCode: string): Promise<void> {
    const target = this.filePath(roomCode)
    await rm(target, { force: true })
  }

  async listRoomCodes(): Promise<readonly string[]> {
    try {
      const entries = await readdir(this.directory)
      return entries
        .filter(name => name.endsWith('.json'))
        .map(name => name.slice(0, -5))
        .sort()
    } catch (error) {
      if ((error as { code?: string }).code === 'ENOENT') {
        return []
      }
      throw error
    }
  }
}
