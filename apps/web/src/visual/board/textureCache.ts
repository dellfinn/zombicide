import type {
  DisposableTexture,
  LoadedTextureAsset,
  TextureCacheEntry,
  TextureCacheStats,
  TileTextureLoadingState,
} from './types'

export type TextureLoaderFn<TTexture extends DisposableTexture = DisposableTexture> = (
  textureRef: string,
) => Promise<LoadedTextureAsset<TTexture>>

export type TextureCacheListener<TTexture extends DisposableTexture = DisposableTexture> = (
  entry: TextureCacheEntry<TTexture>,
) => void

export interface BoardTextureCacheOptions<
  TTexture extends DisposableTexture = DisposableTexture,
> {
  readonly loader: TextureLoaderFn<TTexture>
}

export interface BoardTextureCache<
  TTexture extends DisposableTexture = DisposableTexture,
> {
  acquire(textureRef: string | null): TextureCacheEntry<TTexture>
  release(
    textureRef: string | null,
    options?: { readonly disposeIfUnused?: boolean },
  ): void
  syncActiveRefs(activeRefs: Iterable<string | null>): readonly string[]
  retry(textureRef: string): TextureCacheEntry<TTexture>
  get(textureRef: string | null): TextureCacheEntry<TTexture> | undefined
  has(textureRef: string): boolean
  subscribe(listener: TextureCacheListener<TTexture>): () => void
  getStats(): TextureCacheStats
  disposeAll(): void
}

interface InternalEntry<TTexture extends DisposableTexture> {
  readonly ref: string
  readonly token: number
  state: TileTextureLoadingState
  asset: LoadedTextureAsset<TTexture> | null
  error: string | null
  refCount: number
  disposed: boolean
}

function normalizeRef(textureRef: string | null): string | null {
  if (textureRef === null) return null
  const trimmed = textureRef.trim()
  return trimmed.length > 0 ? trimmed : null
}

function toSnapshot<TTexture extends DisposableTexture>(
  entry: InternalEntry<TTexture>,
): TextureCacheEntry<TTexture> {
  return {
    ref: entry.ref,
    state: entry.state,
    asset: entry.asset,
    error: entry.error,
    refCount: entry.refCount,
  }
}

function createMissingEntry<TTexture extends DisposableTexture>(
  ref: string = '',
): TextureCacheEntry<TTexture> {
  return {
    ref,
    state: 'missing',
    asset: null,
    error: null,
    refCount: 0,
  }
}

/**
 * Cria um cache isolado e determinístico de texturas de tabuleiro (sem estado global mutável).
 * - Deduplica requisições concorrentes ou repetidas pela mesma `textureRef`.
 * - Gerencia `refCount`, limpeza de configurações antigas (`syncActiveRefs`) e `dispose()` seguro.
 * - Descarta automaticamente texturas cujas promessas resolvam após `disposeAll()` ou remoção.
 */
export function createBoardTextureCache<
  TTexture extends DisposableTexture = DisposableTexture,
>(
  options: BoardTextureCacheOptions<TTexture>,
): BoardTextureCache<TTexture> {
  const { loader } = options
  const entries = new Map<string, InternalEntry<TTexture>>()
  const listeners = new Set<TextureCacheListener<TTexture>>()
  let nextToken = 1
  let disposedCount = 0
  let missingQueries = 0

  function notify(entry: InternalEntry<TTexture>): void {
    const snapshot = toSnapshot(entry)
    for (const listener of listeners) {
      listener(snapshot)
    }
  }

  function disposeEntry(entry: InternalEntry<TTexture>): void {
    if (entry.disposed) return
    entry.disposed = true
    if (entry.asset) {
      entry.asset.texture.dispose()
      entry.asset = null
      disposedCount += 1
    }
  }

  function startLoad(entry: InternalEntry<TTexture>): void {
    entry.state = 'loading'
    entry.error = null
    const expectedToken = entry.token

    void loader(entry.ref).then(
      loadedAsset => {
        const current = entries.get(entry.ref)
        if (entry.disposed || current !== entry || current.token !== expectedToken) {
          loadedAsset.texture.dispose()
          disposedCount += 1
          return
        }
        entry.state = 'loaded'
        entry.asset = loadedAsset
        entry.error = null
        notify(entry)
      },
      (err: unknown) => {
        const current = entries.get(entry.ref)
        if (entry.disposed || current !== entry || current.token !== expectedToken) {
          return
        }
        entry.state = 'error'
        entry.asset = null
        entry.error = err instanceof Error ? err.message : String(err)
        notify(entry)
      },
    )
  }

  function acquire(textureRef: string | null): TextureCacheEntry<TTexture> {
    const ref = normalizeRef(textureRef)
    if (ref === null) {
      missingQueries += 1
      return createMissingEntry<TTexture>()
    }

    const existing = entries.get(ref)
    if (existing && !existing.disposed) {
      existing.refCount += 1
      return toSnapshot(existing)
    }

    const created: InternalEntry<TTexture> = {
      ref,
      token: nextToken++,
      state: 'loading',
      asset: null,
      error: null,
      refCount: 1,
      disposed: false,
    }
    entries.set(ref, created)
    startLoad(created)
    return toSnapshot(created)
  }

  function release(
    textureRef: string | null,
    releaseOptions?: { readonly disposeIfUnused?: boolean },
  ): void {
    const ref = normalizeRef(textureRef)
    if (ref === null) return

    const existing = entries.get(ref)
    if (!existing) return

    existing.refCount = Math.max(0, existing.refCount - 1)
    if (releaseOptions?.disposeIfUnused && existing.refCount === 0) {
      entries.delete(ref)
      disposeEntry(existing)
    }
  }

  function syncActiveRefs(activeRefs: Iterable<string | null>): readonly string[] {
    const activeSet = new Set<string>()
    for (const raw of activeRefs) {
      const normalized = normalizeRef(raw)
      if (normalized !== null) {
        activeSet.add(normalized)
      }
    }

    const removed: string[] = []
    for (const [ref, entry] of entries.entries()) {
      if (!activeSet.has(ref)) {
        entries.delete(ref)
        disposeEntry(entry)
        removed.push(ref)
      }
    }
    return removed
  }

  function retry(textureRef: string): TextureCacheEntry<TTexture> {
    const ref = normalizeRef(textureRef)
    if (ref === null) {
      missingQueries += 1
      return createMissingEntry<TTexture>()
    }

    const existing = entries.get(ref)
    const refCount = existing ? Math.max(1, existing.refCount) : 1
    if (existing) {
      entries.delete(ref)
      disposeEntry(existing)
    }

    const fresh: InternalEntry<TTexture> = {
      ref,
      token: nextToken++,
      state: 'loading',
      asset: null,
      error: null,
      refCount,
      disposed: false,
    }
    entries.set(ref, fresh)
    startLoad(fresh)
    return toSnapshot(fresh)
  }

  function get(textureRef: string | null): TextureCacheEntry<TTexture> | undefined {
    const ref = normalizeRef(textureRef)
    if (ref === null) return createMissingEntry<TTexture>()
    const existing = entries.get(ref)
    return existing ? toSnapshot(existing) : undefined
  }

  function has(textureRef: string): boolean {
    const ref = normalizeRef(textureRef)
    return ref !== null && entries.has(ref)
  }

  function subscribe(listener: TextureCacheListener<TTexture>): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function getStats(): TextureCacheStats {
    let loadedCount = 0
    let loadingCount = 0
    let errorCount = 0

    for (const entry of entries.values()) {
      if (entry.state === 'loaded') loadedCount += 1
      else if (entry.state === 'loading') loadingCount += 1
      else if (entry.state === 'error') errorCount += 1
    }

    return {
      entryCount: entries.size,
      loadedCount,
      loadingCount,
      errorCount,
      missingCount: missingQueries,
      disposedCount,
    }
  }

  function disposeAll(): void {
    for (const entry of entries.values()) {
      disposeEntry(entry)
    }
    entries.clear()
    listeners.clear()
  }

  return {
    acquire,
    release,
    syncActiveRefs,
    retry,
    get,
    has,
    subscribe,
    getStats,
    disposeAll,
  }
}
