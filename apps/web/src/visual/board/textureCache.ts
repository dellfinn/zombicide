import type {
  DisposableTexture,
  LoadedTextureAsset,
  TextureCacheEntry,
  TextureCacheStats,
  TileTextureLoadingState,
} from "./types";

export type TextureLoaderFn<TTexture extends DisposableTexture = DisposableTexture> = (
  textureRef: string,
) => Promise<LoadedTextureAsset<TTexture>>;

export type TextureCacheListener<TTexture extends DisposableTexture = DisposableTexture> = (
  entry: TextureCacheEntry<TTexture>,
) => void;

export interface BoardTextureCacheOptions<TTexture extends DisposableTexture = DisposableTexture> {
  readonly loader: TextureLoaderFn<TTexture>;
}

export interface BoardTextureCache<TTexture extends DisposableTexture = DisposableTexture> {
  acquire(textureRef: string | null): TextureCacheEntry<TTexture>;
  release(textureRef: string | null, options?: { readonly disposeIfUnused?: boolean }): void;
  syncActiveRefs(activeRefs: Iterable<string | null>): readonly string[];
  retry(textureRef: string): TextureCacheEntry<TTexture>;
  get(textureRef: string | null): TextureCacheEntry<TTexture> | undefined;
  has(textureRef: string): boolean;
  subscribe(listener: TextureCacheListener<TTexture>): () => void;
  getStats(): TextureCacheStats;
  disposeAll(): void;
}

interface InternalEntry<TTexture extends DisposableTexture> {
  readonly ref: string;
  readonly token: number;
  state: TileTextureLoadingState;
  asset: LoadedTextureAsset<TTexture> | null;
  error: string | null;
  refCount: number;
  disposed: boolean;
}

function normalizeRef(textureRef: string | null): string | null {
  if (textureRef === null) return null;
  const trimmed = textureRef.trim();
  return trimmed.length > 0 ? trimmed : null;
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
  };
}

function createMissingEntry<TTexture extends DisposableTexture>(
  ref: string = "",
): TextureCacheEntry<TTexture> {
  return {
    ref,
    state: "missing",
    asset: null,
    error: null,
    refCount: 0,
  };
}

class BoardTextureCacheImpl<
  TTexture extends DisposableTexture,
> implements BoardTextureCache<TTexture> {
  private readonly loader: TextureLoaderFn<TTexture>;
  private readonly entries = new Map<string, InternalEntry<TTexture>>();
  private readonly listeners = new Set<TextureCacheListener<TTexture>>();
  private nextToken = 1;
  private disposedCount = 0;
  private missingQueries = 0;

  constructor(loader: TextureLoaderFn<TTexture>) {
    this.loader = loader;
  }

  private notify(entry: InternalEntry<TTexture>): void {
    const snapshot = toSnapshot(entry);
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private disposeEntry(entry: InternalEntry<TTexture>): void {
    if (entry.disposed) return;
    entry.disposed = true;
    if (entry.asset) {
      entry.asset.texture.dispose();
      entry.asset = null;
      this.disposedCount += 1;
    }
  }

  private async runLoad(entry: InternalEntry<TTexture>): Promise<void> {
    const expectedToken = entry.token;
    try {
      const loadedAsset = await this.loader(entry.ref);
      const current = this.entries.get(entry.ref);
      if (entry.disposed || current !== entry || current.token !== expectedToken) {
        loadedAsset.texture.dispose();
        this.disposedCount += 1;
        return;
      }
      entry.state = "loaded";
      entry.asset = loadedAsset;
      entry.error = null;
      this.notify(entry);
    } catch (err: unknown) {
      const current = this.entries.get(entry.ref);
      if (entry.disposed || current !== entry || current.token !== expectedToken) {
        return;
      }
      entry.state = "error";
      entry.asset = null;
      entry.error = err instanceof Error ? err.message : String(err);
      this.notify(entry);
    }
  }

  private startLoad(entry: InternalEntry<TTexture>): void {
    entry.state = "loading";
    entry.error = null;
    void this.runLoad(entry);
  }

  acquire(textureRef: string | null): TextureCacheEntry<TTexture> {
    const ref = normalizeRef(textureRef);
    if (ref === null) {
      this.missingQueries += 1;
      return createMissingEntry<TTexture>();
    }

    const existing = this.entries.get(ref);
    if (existing && !existing.disposed) {
      existing.refCount += 1;
      return toSnapshot(existing);
    }

    const created: InternalEntry<TTexture> = {
      ref,
      token: this.nextToken++,
      state: "loading",
      asset: null,
      error: null,
      refCount: 1,
      disposed: false,
    };
    this.entries.set(ref, created);
    this.startLoad(created);
    return toSnapshot(created);
  }

  release(
    textureRef: string | null,
    releaseOptions?: { readonly disposeIfUnused?: boolean },
  ): void {
    const ref = normalizeRef(textureRef);
    if (ref === null) return;

    const existing = this.entries.get(ref);
    if (!existing) return;

    existing.refCount = Math.max(0, existing.refCount - 1);
    if (releaseOptions?.disposeIfUnused === true && existing.refCount === 0) {
      this.entries.delete(ref);
      this.disposeEntry(existing);
    }
  }

  syncActiveRefs(activeRefs: Iterable<string | null>): readonly string[] {
    const activeSet = new Set<string>();
    for (const raw of activeRefs) {
      const normalized = normalizeRef(raw);
      if (normalized !== null) {
        activeSet.add(normalized);
      }
    }

    const removed: string[] = [];
    for (const [ref, entry] of this.entries.entries()) {
      if (!activeSet.has(ref)) {
        this.entries.delete(ref);
        this.disposeEntry(entry);
        removed.push(ref);
      }
    }
    return removed;
  }

  retry(textureRef: string): TextureCacheEntry<TTexture> {
    const ref = normalizeRef(textureRef);
    if (ref === null) {
      this.missingQueries += 1;
      return createMissingEntry<TTexture>();
    }

    const existing = this.entries.get(ref);
    const refCount = existing ? Math.max(1, existing.refCount) : 1;
    if (existing) {
      this.entries.delete(ref);
      this.disposeEntry(existing);
    }

    const fresh: InternalEntry<TTexture> = {
      ref,
      token: this.nextToken++,
      state: "loading",
      asset: null,
      error: null,
      refCount,
      disposed: false,
    };
    this.entries.set(ref, fresh);
    this.startLoad(fresh);
    return toSnapshot(fresh);
  }

  get(textureRef: string | null): TextureCacheEntry<TTexture> | undefined {
    const ref = normalizeRef(textureRef);
    if (ref === null) return createMissingEntry<TTexture>();
    const existing = this.entries.get(ref);
    return existing ? toSnapshot(existing) : undefined;
  }

  has(textureRef: string): boolean {
    const ref = normalizeRef(textureRef);
    return ref !== null && this.entries.has(ref);
  }

  subscribe(listener: TextureCacheListener<TTexture>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getStats(): TextureCacheStats {
    let loadedCount = 0;
    let loadingCount = 0;
    let errorCount = 0;

    for (const entry of this.entries.values()) {
      if (entry.state === "loaded") loadedCount += 1;
      else if (entry.state === "loading") loadingCount += 1;
      else if (entry.state === "error") errorCount += 1;
    }

    return {
      entryCount: this.entries.size,
      loadedCount,
      loadingCount,
      errorCount,
      missingCount: this.missingQueries,
      disposedCount: this.disposedCount,
    };
  }

  disposeAll(): void {
    for (const entry of this.entries.values()) {
      this.disposeEntry(entry);
    }
    this.entries.clear();
    this.listeners.clear();
  }
}

/**
 * Cria um cache isolado e determinístico de texturas de tabuleiro (sem estado global mutável).
 */
export function createBoardTextureCache<TTexture extends DisposableTexture = DisposableTexture>(
  options: BoardTextureCacheOptions<TTexture>,
): BoardTextureCache<TTexture> {
  return new BoardTextureCacheImpl(options.loader);
}
