// @ts-expect-error TS5097: Node 26 native TypeScript test runner requires explicit .ts extension
import { normalizeRoomCode } from './roomCode.ts'
import type { SessionStorageAdapter } from './types'

const SESSION_KEY_PREFIX = 'vigilia:lobby:session:'

export function getSessionTokenStorageKey(roomCode: string): string {
  return `${SESSION_KEY_PREFIX}${normalizeRoomCode(roomCode)}`
}

export function createMemorySessionStorage(
  initial?: Readonly<Record<string, string>>,
): SessionStorageAdapter {
  const store = new Map<string, string>()
  if (initial) {
    for (const [key, value] of Object.entries(initial)) {
      store.set(key, value)
    }
  }
  return {
    getItem(key: string): string | null {
      return store.get(key) ?? null
    },
    setItem(key: string, value: string): void {
      store.set(key, value)
    },
    removeItem(key: string): void {
      store.delete(key)
    },
  }
}

export function createBrowserSessionStorage(
  target?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SessionStorageAdapter {
  const fallback = createMemorySessionStorage()
  const resolvedTarget =
    target !== undefined
      ? target
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null

  if (!resolvedTarget) {
    return fallback
  }

  return {
    getItem(key: string): string | null {
      try {
        return resolvedTarget.getItem(key)
      } catch {
        return fallback.getItem(key)
      }
    },
    setItem(key: string, value: string): void {
      try {
        resolvedTarget.setItem(key, value)
      } catch {
        fallback.setItem(key, value)
      }
    },
    removeItem(key: string): void {
      try {
        resolvedTarget.removeItem(key)
      } catch {
        fallback.removeItem(key)
      }
    },
  }
}

export function readStoredSessionToken(
  storage: SessionStorageAdapter,
  roomCode: string,
): string | null {
  const key = getSessionTokenStorageKey(roomCode)
  const value = storage.getItem(key)
  if (!value || !value.trim()) {
    return null
  }
  return value.trim()
}

export function writeStoredSessionToken(
  storage: SessionStorageAdapter,
  roomCode: string,
  sessionToken: string,
): void {
  const normalizedToken = sessionToken.trim()
  if (!normalizedToken) {
    return
  }
  storage.setItem(getSessionTokenStorageKey(roomCode), normalizedToken)
}

export function clearStoredSessionToken(
  storage: SessionStorageAdapter,
  roomCode: string,
): void {
  storage.removeItem(getSessionTokenStorageKey(roomCode))
}
