import * as THREE from "three";
import {
  getRoadVariantPbrUrls,
  type RoadNetworkPlacement,
  type RoadVariantId,
} from "./roadOverlayMath.ts";

interface RoadVariantMaterialEntry {
  readonly material: THREE.MeshStandardMaterial;
  readonly textures: THREE.Texture[];
}

const DEFAULT_ANISOTROPY = 8;

function configureRoadTexture(
  texture: THREE.Texture,
  channel: "albedo" | "normal" | "roughness",
): THREE.Texture {
  texture.colorSpace = channel === "albedo" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = DEFAULT_ANISOTROPY;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createRoadVariantMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    roughness: 0.9,
    metalness: 0.04,
  });
}

function applyChannelTexture(
  entry: RoadVariantMaterialEntry,
  channel: "albedo" | "normal" | "roughness",
  texture: THREE.Texture,
): void {
  configureRoadTexture(texture, channel);
  entry.textures.push(texture);
  if (channel === "albedo") {
    entry.material.map = texture;
    entry.material.opacity = 1;
  } else if (channel === "normal") {
    entry.material.normalMap = texture;
    entry.material.normalScale.set(0.85, 0.85);
  } else {
    entry.material.roughnessMap = texture;
    entry.material.roughness = 1.0;
  }
  entry.material.needsUpdate = true;
}

export class RoadMaterialCache {
  private readonly cache = new Map<RoadVariantId, RoadVariantMaterialEntry>();
  private readonly startedLoads = new Set<RoadVariantId>();
  private disposed = false;
  private invalidateFn: () => void = () => {};

  setInvalidate(fn: () => void): void {
    this.invalidateFn = fn;
  }

  getMaterialsForPlacements(
    placements: readonly RoadNetworkPlacement[],
  ): Map<RoadVariantId, THREE.MeshStandardMaterial> {
    const active = new Map<RoadVariantId, THREE.MeshStandardMaterial>();
    for (const placement of placements) {
      let entry = this.cache.get(placement.variantId);
      if (!entry) {
        entry = { material: createRoadVariantMaterial(), textures: [] };
        this.cache.set(placement.variantId, entry);
      }
      active.set(placement.variantId, entry.material);
    }
    return active;
  }

  ensureLoaded(variantIds: Iterable<RoadVariantId>): void {
    this.disposed = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    for (const variantId of variantIds) {
      if (this.startedLoads.has(variantId)) continue;
      const entry = this.cache.get(variantId);
      if (!entry) continue;

      this.startedLoads.add(variantId);
      const urls = getRoadVariantPbrUrls(variantId);
      this.loadChannel(loader, variantId, entry, "albedo", urls.albedo);
      this.loadChannel(loader, variantId, entry, "normal", urls.normal);
      this.loadChannel(loader, variantId, entry, "roughness", urls.roughness);
    }
    this.invalidateFn();
  }

  disposeAll(): void {
    this.disposed = true;
    for (const entry of this.cache.values()) {
      for (const texture of entry.textures) {
        texture.dispose();
      }
      entry.textures.length = 0;
      entry.material.dispose();
    }
    this.cache.clear();
    this.startedLoads.clear();
  }

  private loadChannel(
    loader: THREE.TextureLoader,
    variantId: RoadVariantId,
    entry: RoadVariantMaterialEntry,
    channel: "albedo" | "normal" | "roughness",
    url: string,
  ): void {
    loader.load(
      url,
      (texture) => {
        if (this.disposed || this.cache.get(variantId) !== entry) {
          texture.dispose();
          return;
        }
        applyChannelTexture(entry, channel, texture);
        this.invalidateFn();
      },
      undefined,
      () => {
        // Fallback silencioso intencional: mantém opacity=0 se o albedo ainda não existir em disco.
      },
    );
  }
}
