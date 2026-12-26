import type * as THREE from "three";
import type {
  DisposableTexture,
  FloorCategory,
  FloorTextureManifest,
  MaterialFamily,
  ModularTextureLoadState,
  ModularTextureStateEvent,
} from "./contractTypes.ts";
import type { PbrMaterialFactory, PbrTextureLoaderFn } from "./pbrThreeFactory.ts";

export interface DisposableMaterial {
  dispose(): void;
}

export interface PbrResourcePoolStats {
  readonly variantCount: number;
  readonly decalCount: number;
  readonly loadedTextureCount: number;
  readonly failedTextureCount: number;
  readonly disposedTextureCount: number;
  readonly disposedMaterialCount: number;
  readonly isDisposed: boolean;
}

export interface PbrResourcePool<TMaterial extends DisposableMaterial> {
  getVariantMaterial(
    variantId: string,
    fallbackCategory?: FloorCategory,
    fallbackFamily?: MaterialFamily,
  ): TMaterial;
  getDecalMaterial(decalId: string, opacity?: number): TMaterial;
  getAssetState(assetKey: string): ModularTextureLoadState;
  isDecalLoaded(decalId: string): boolean;
  flushDetailChannels?(): void;
  getStats(): PbrResourcePoolStats;
  disposeAll(): void;
}

export type ThreePbrMaterialPool = PbrResourcePool<THREE.MeshStandardMaterial>;

export interface CreatePbrResourcePoolOptions<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
> {
  readonly manifest?: FloorTextureManifest;
  readonly loadTexture: PbrTextureLoaderFn<TTexture>;
  readonly materialFactory: PbrMaterialFactory<TTexture, TMaterial>;
  readonly deferDetailChannels?: boolean;
  readonly onInvalidate?: () => void;
  readonly onStateChange?: (event: ModularTextureStateEvent) => void;
}

export interface CreateThreePbrMaterialPoolOptions {
  readonly manifest?: FloorTextureManifest;
  readonly anisotropy?: number;
  readonly crossOrigin?: string;
  readonly deferDetailChannels?: boolean;
  readonly onInvalidate?: () => void;
  readonly onStateChange?: (event: ModularTextureStateEvent) => void;
}
