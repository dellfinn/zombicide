import type {
  DisposableTexture,
  FloorDecalManifestEntry,
  FloorVariantManifestEntry,
  ModularTextureLoadState,
} from "./contractTypes.ts";
import type { DisposableMaterial } from "./pbrPoolTypes.ts";
import type { PbrMaterialFactory, PbrTextureLoaderFn } from "./pbrThreeFactory.ts";

export interface VariantLoadTracker {
  remaining: number;
  anyLoaded: boolean;
  firstError: string | undefined;
}

export interface PbrPoolLoaderHost<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
> {
  readonly loadTexture: PbrTextureLoaderFn<TTexture>;
  readonly materialFactory: PbrMaterialFactory<TTexture, TMaterial>;
  readonly texturesByUrl: Map<string, TTexture>;
  readonly pendingLoads: Set<string>;
  readonly loadedDecals: Set<string>;
  isDisposed(): boolean;
  emitState(
    assetKey: string,
    assetType: "variant" | "decal",
    state: ModularTextureLoadState,
    error?: string,
  ): void;
  storeOrReuseTexture(url: string, texture: TTexture): TTexture;
  recordDisposedTexture(): void;
  recordFailedTexture(): void;
  invalidate(): void;
}

function finalizeVariantChannel<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(
  host: PbrPoolLoaderHost<TTexture, TMaterial>,
  variantId: string,
  tracker: VariantLoadTracker,
): void {
  tracker.remaining -= 1;
  if (tracker.remaining <= 0) {
    const hasOnlyErrors = tracker.firstError !== undefined && !tracker.anyLoaded;
    host.emitState(
      variantId,
      "variant",
      hasOnlyErrors ? "error" : "loaded",
      hasOnlyErrors ? tracker.firstError : undefined,
    );
  }
  host.invalidate();
}

async function fetchVariantChannel<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(
  host: PbrPoolLoaderHost<TTexture, TMaterial>,
  variantId: string,
  channel: "albedo" | "normal" | "roughness",
  url: string,
  material: TMaterial,
  tracker: VariantLoadTracker,
): Promise<void> {
  const loadKey = `variant:${variantId}:${channel}:${url}`;
  host.pendingLoads.add(loadKey);
  try {
    const texture = await host.loadTexture(url, channel);
    host.pendingLoads.delete(loadKey);
    if (host.isDisposed()) {
      texture.dispose();
      host.recordDisposedTexture();
      return;
    }
    const stored = host.storeOrReuseTexture(url, texture);
    host.materialFactory.applyVariantTexture(material, channel, stored);
    tracker.anyLoaded = true;
    finalizeVariantChannel(host, variantId, tracker);
  } catch (err: unknown) {
    host.pendingLoads.delete(loadKey);
    if (host.isDisposed()) return;
    host.recordFailedTexture();
    tracker.firstError ??= err instanceof Error ? err.message : `Falha ao carregar textura: ${url}`;
    finalizeVariantChannel(host, variantId, tracker);
  }
}

export function loadAndAttachVariantChannels<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(
  host: PbrPoolLoaderHost<TTexture, TMaterial>,
  variantId: string,
  spec: FloorVariantManifestEntry,
  material: TMaterial,
): void {
  const channels: readonly (readonly ["albedo" | "normal" | "roughness", string])[] = [
    ["albedo", spec.albedo],
    ["normal", spec.normal],
    ["roughness", spec.roughness],
  ];
  host.emitState(variantId, "variant", "loading");
  const tracker: VariantLoadTracker = {
    remaining: channels.length,
    anyLoaded: false,
    firstError: undefined,
  };
  for (const [channel, url] of channels) {
    if (url.trim() === "") {
      tracker.remaining -= 1;
    } else if (host.texturesByUrl.has(url)) {
      const existing = host.texturesByUrl.get(url);
      if (existing) host.materialFactory.applyVariantTexture(material, channel, existing);
      tracker.anyLoaded = true;
      tracker.remaining -= 1;
    } else if (host.pendingLoads.has(`variant:${variantId}:${channel}:${url}`)) {
      tracker.remaining -= 1;
    } else {
      void fetchVariantChannel(host, variantId, channel, url, material, tracker);
    }
  }
  if (tracker.remaining <= 0) {
    host.emitState(variantId, "variant", tracker.anyLoaded ? "loaded" : "fallback");
    host.invalidate();
  }
}

async function fetchDecalTexture<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(
  host: PbrPoolLoaderHost<TTexture, TMaterial>,
  decalId: string,
  url: string,
  material: TMaterial,
  opacity: number,
): Promise<void> {
  const loadKey = `decal:${decalId}:${url}`;
  host.pendingLoads.add(loadKey);
  try {
    const texture = await host.loadTexture(url, "decal");
    host.pendingLoads.delete(loadKey);
    if (host.isDisposed()) {
      texture.dispose();
      host.recordDisposedTexture();
      return;
    }
    const stored = host.storeOrReuseTexture(url, texture);
    host.materialFactory.applyDecalTexture(material, stored, opacity);
    host.loadedDecals.add(decalId);
    host.emitState(decalId, "decal", "loaded");
    host.invalidate();
  } catch (err: unknown) {
    host.pendingLoads.delete(loadKey);
    if (host.isDisposed()) return;
    host.recordFailedTexture();
    const message = err instanceof Error ? err.message : `Falha ao carregar decalque: ${url}`;
    host.emitState(decalId, "decal", "error", message);
    host.invalidate();
  }
}

export function loadAndAttachDecalTexture<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(
  host: PbrPoolLoaderHost<TTexture, TMaterial>,
  decalId: string,
  spec: FloorDecalManifestEntry,
  material: TMaterial,
  opacity: number,
): void {
  const url = spec.albedo;
  if (url.trim() === "") {
    host.emitState(decalId, "decal", "fallback");
    return;
  }
  const existing = host.texturesByUrl.get(url);
  if (existing) {
    host.materialFactory.applyDecalTexture(material, existing, opacity);
    host.loadedDecals.add(decalId);
    host.emitState(decalId, "decal", "loaded");
    host.invalidate();
    return;
  }
  host.emitState(decalId, "decal", "loading");
  if (!host.pendingLoads.has(`decal:${decalId}:${url}`)) {
    void fetchDecalTexture(host, decalId, url, material, opacity);
  }
}
