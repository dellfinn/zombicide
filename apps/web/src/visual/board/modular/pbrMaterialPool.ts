import type * as THREE from "three";
import type {
  DisposableTexture,
  FloorCategory,
  FloorDecalManifestEntry,
  FloorVariantManifestEntry,
  MaterialFamily,
  ModularTextureLoadState,
  ModularTextureStateEvent,
} from "./contractTypes.ts";
import { resolveFallbackMaterialStyle, type FallbackMaterialStyle } from "./pbrFallbackStyles.ts";
import {
  loadAndAttachDecalTexture,
  loadAndAttachVariantChannels,
  type PbrPoolLoaderHost,
} from "./pbrPoolLoaders.ts";
import type {
  CreatePbrResourcePoolOptions,
  CreateThreePbrMaterialPoolOptions,
  DisposableMaterial,
  PbrResourcePool,
  PbrResourcePoolStats,
  ThreePbrMaterialPool,
} from "./pbrPoolTypes.ts";
import {
  THREE_MATERIAL_FACTORY,
  createThreePbrTextureLoader,
  type PbrMaterialFactory,
  type PbrTextureChannel,
  type PbrTextureLoaderFn,
} from "./pbrThreeFactory.ts";

export {
  createThreePbrTextureLoader,
  resolveFallbackMaterialStyle,
  type CreatePbrResourcePoolOptions,
  type CreateThreePbrMaterialPoolOptions,
  type DisposableMaterial,
  type FallbackMaterialStyle,
  type PbrMaterialFactory,
  type PbrResourcePool,
  type PbrResourcePoolStats,
  type PbrTextureChannel,
  type PbrTextureLoaderFn,
  type ThreePbrMaterialPool,
};

class PbrResourcePoolImpl<TTexture extends DisposableTexture, TMaterial extends DisposableMaterial>
  implements PbrResourcePool<TMaterial>, PbrPoolLoaderHost<TTexture, TMaterial>
{
  readonly loadTexture: PbrTextureLoaderFn<TTexture>;
  readonly materialFactory: PbrMaterialFactory<TTexture, TMaterial>;
  private readonly onInvalidate?: () => void;
  private readonly onStateChange?: (event: ModularTextureStateEvent) => void;
  private readonly variantSpecs = new Map<string, FloorVariantManifestEntry>();
  private readonly decalSpecs = new Map<string, FloorDecalManifestEntry>();
  private readonly variantMaterials = new Map<string, TMaterial>();
  private readonly decalMaterials = new Map<string, TMaterial>();
  readonly texturesByUrl = new Map<string, TTexture>();
  readonly pendingLoads = new Set<string>();
  private readonly assetStates = new Map<string, ModularTextureLoadState>();
  readonly loadedDecals = new Set<string>();
  private deferDetailChannels: boolean;
  private readonly deferredDetailTasks: (() => void)[] = [];
  private detailFlushTimerId: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private loadedTextureCount = 0;
  private failedTextureCount = 0;
  private disposedTextureCount = 0;
  private disposedMaterialCount = 0;

  constructor(options: CreatePbrResourcePoolOptions<TTexture, TMaterial>) {
    this.loadTexture = options.loadTexture;
    this.materialFactory = options.materialFactory;
    this.deferDetailChannels = options.deferDetailChannels === true;
    this.onInvalidate = options.onInvalidate;
    this.onStateChange = options.onStateChange;
    if (options.manifest) {
      for (const v of options.manifest.variants) this.variantSpecs.set(v.id, v);
      for (const d of options.manifest.decals) this.decalSpecs.set(d.id, d);
    }
  }

  shouldDeferDetailChannels(): boolean {
    return this.deferDetailChannels;
  }
  enqueueDeferredDetailTask(task: () => void): void {
    if (this.disposed) return;
    if (!this.deferDetailChannels) {
      task();
      return;
    }
    this.deferredDetailTasks.push(task);
  }
  flushDetailChannels(): void {
    if (!this.deferDetailChannels) return;
    this.deferDetailChannels = false;
    if (this.disposed) {
      this.deferredDetailTasks.length = 0;
      return;
    }
    const tasks = this.deferredDetailTasks.splice(0);
    if (tasks.length === 0) return;
    if (typeof window === "undefined") {
      for (const task of tasks) {
        task();
      }
      return;
    }
    let idx = 0;
    const drainNext = () => {
      this.detailFlushTimerId = null;
      if (this.disposed || idx >= tasks.length) return;
      const task = tasks[idx];
      idx += 1;
      task();
      if (idx < tasks.length && !this.disposed) {
        this.detailFlushTimerId = setTimeout(drainNext, 60);
      }
    };
    drainNext();
  }
  isDisposed(): boolean {
    return this.disposed;
  }
  recordDisposedTexture(): void {
    this.disposedTextureCount += 1;
  }
  recordFailedTexture(): void {
    this.failedTextureCount += 1;
  }
  invalidate(): void {
    this.onInvalidate?.();
  }

  emitState(
    assetKey: string,
    assetType: "variant" | "decal",
    state: ModularTextureLoadState,
    error?: string,
  ): void {
    this.assetStates.set(assetKey, state);
    const hasError = error !== undefined && error !== "";
    this.onStateChange?.({ assetKey, assetType, state, ...(hasError ? { error } : {}) });
  }

  storeOrReuseTexture(url: string, texture: TTexture): TTexture {
    const alreadyStored = this.texturesByUrl.get(url);
    if (alreadyStored) {
      texture.dispose();
      this.disposedTextureCount += 1;
      return alreadyStored;
    }
    this.texturesByUrl.set(url, texture);
    this.loadedTextureCount += 1;
    return texture;
  }

  getVariantMaterial(
    variantId: string,
    fallbackCategory?: FloorCategory,
    fallbackFamily?: MaterialFamily,
  ): TMaterial {
    const existing = this.variantMaterials.get(variantId);
    if (existing) return existing;
    const spec = this.variantSpecs.get(variantId);
    const style = resolveFallbackMaterialStyle(
      variantId,
      spec?.category ?? fallbackCategory,
      spec?.materialFamily ?? fallbackFamily,
    );
    const material = this.materialFactory.createVariantMaterial(style);
    this.variantMaterials.set(variantId, material);
    if (spec && !this.disposed) loadAndAttachVariantChannels(this, variantId, spec, material);
    else this.emitState(variantId, "variant", "fallback");
    return material;
  }

  getDecalMaterial(decalId: string, opacity?: number): TMaterial {
    const spec = this.decalSpecs.get(decalId);
    const resolvedOpacity = opacity ?? spec?.opacity ?? 0.65;
    const cacheKey = `${decalId}@${resolvedOpacity.toFixed(2)}`;
    const existing = this.decalMaterials.get(cacheKey);
    if (existing) return existing;
    const material = this.materialFactory.createDecalMaterial(resolvedOpacity);
    this.decalMaterials.set(cacheKey, material);
    if (spec && !this.disposed) {
      loadAndAttachDecalTexture(this, decalId, spec, material, resolvedOpacity);
    } else {
      this.emitState(decalId, "decal", "fallback");
    }
    return material;
  }

  getAssetState(assetKey: string): ModularTextureLoadState {
    return this.assetStates.get(assetKey) ?? "idle";
  }
  isDecalLoaded(decalId: string): boolean {
    return this.loadedDecals.has(decalId);
  }
  getStats(): PbrResourcePoolStats {
    return {
      variantCount: this.variantMaterials.size,
      decalCount: this.decalMaterials.size,
      loadedTextureCount: this.loadedTextureCount,
      failedTextureCount: this.failedTextureCount,
      disposedTextureCount: this.disposedTextureCount,
      disposedMaterialCount: this.disposedMaterialCount,
      isDisposed: this.disposed,
    };
  }

  disposeAll(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const texture of this.texturesByUrl.values()) {
      texture.dispose();
      this.disposedTextureCount += 1;
    }
    this.texturesByUrl.clear();
    for (const material of this.variantMaterials.values()) {
      material.dispose();
      this.disposedMaterialCount += 1;
    }
    this.variantMaterials.clear();
    for (const material of this.decalMaterials.values()) {
      material.dispose();
      this.disposedMaterialCount += 1;
    }
    this.decalMaterials.clear();
    this.loadedDecals.clear();
    this.deferredDetailTasks.length = 0;
    if (this.detailFlushTimerId !== null) {
      clearTimeout(this.detailFlushTimerId);
      this.detailFlushTimerId = null;
    }
    this.pendingLoads.clear();
    this.assetStates.clear();
  }
}

export function createPbrResourcePool<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(options: CreatePbrResourcePoolOptions<TTexture, TMaterial>): PbrResourcePool<TMaterial> {
  return new PbrResourcePoolImpl(options);
}

export function createThreePbrMaterialPool(
  options?: CreateThreePbrMaterialPoolOptions,
): ThreePbrMaterialPool {
  return createPbrResourcePool<THREE.Texture, THREE.MeshStandardMaterial>({
    manifest: options?.manifest,
    loadTexture: createThreePbrTextureLoader({
      anisotropy: options?.anisotropy,
      crossOrigin: options?.crossOrigin,
    }),
    materialFactory: THREE_MATERIAL_FACTORY,
    deferDetailChannels: options?.deferDetailChannels,
    onInvalidate: options?.onInvalidate,
    onStateChange: options?.onStateChange,
  });
}
