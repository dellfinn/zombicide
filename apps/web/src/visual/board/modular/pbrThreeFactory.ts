import * as THREE from "three";
import type { FallbackMaterialStyle } from "./pbrFallbackStyles.ts";

export type PbrTextureChannel = "albedo" | "normal" | "roughness" | "decal";

export type PbrTextureLoaderFn<TTexture> = (
  url: string,
  channel: PbrTextureChannel,
) => Promise<TTexture>;

export interface PbrMaterialFactory<TTexture, TMaterial> {
  createVariantMaterial(style: FallbackMaterialStyle): TMaterial;
  createDecalMaterial(defaultOpacity: number): TMaterial;
  applyVariantTexture(
    material: TMaterial,
    channel: "albedo" | "normal" | "roughness",
    texture: TTexture,
  ): void;
  applyDecalTexture(material: TMaterial, texture: TTexture, opacity: number): void;
}

export function createThreePbrTextureLoader(options?: {
  readonly anisotropy?: number;
  readonly crossOrigin?: string;
}): PbrTextureLoaderFn<THREE.Texture> {
  const anisotropy = Math.max(1, Math.min(16, Math.floor(options?.anisotropy ?? 8)));
  const crossOrigin = options?.crossOrigin ?? "anonymous";

  return (url: string, channel: PbrTextureChannel): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin(crossOrigin);
      loader.load(
        url,
        (texture) => {
          texture.colorSpace =
            channel === "albedo" || channel === "decal" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          const wrap = channel === "decal" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
          texture.wrapS = wrap;
          texture.wrapT = wrap;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.anisotropy = anisotropy;
          texture.generateMipmaps = true;
          texture.needsUpdate = true;
          resolve(texture);
        },
        undefined,
        (err) => {
          const message =
            err instanceof Error ? err.message : `Falha ao carregar textura PBR: ${url}`;
          reject(new Error(message));
        },
      );
    });
}

let sharedAlbedoPlaceholder: THREE.DataTexture | null = null;
let sharedNormalPlaceholder: THREE.DataTexture | null = null;
let sharedRoughnessPlaceholder: THREE.DataTexture | null = null;

function createSolid1x1Texture(
  r: number,
  g: number,
  b: number,
  a: number,
  isColor: boolean,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function getSharedPlaceholderTextures() {
  sharedAlbedoPlaceholder ??= createSolid1x1Texture(255, 255, 255, 255, true);
  sharedNormalPlaceholder ??= createSolid1x1Texture(128, 128, 255, 255, false);
  sharedRoughnessPlaceholder ??= createSolid1x1Texture(255, 255, 255, 255, false);
  return {
    albedo: sharedAlbedoPlaceholder,
    normal: sharedNormalPlaceholder,
    roughness: sharedRoughnessPlaceholder,
  };
}

export const THREE_MATERIAL_FACTORY: PbrMaterialFactory<THREE.Texture, THREE.MeshStandardMaterial> =
  {
    createVariantMaterial(style: FallbackMaterialStyle): THREE.MeshStandardMaterial {
      const placeholders = getSharedPlaceholderTextures();
      return new THREE.MeshStandardMaterial({
        color: style.color,
        map: placeholders.albedo,
        normalMap: placeholders.normal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: placeholders.roughness,
        roughness: style.roughness,
        metalness: style.metalness,
      });
    },

    createDecalMaterial(_defaultOpacity: number): THREE.MeshStandardMaterial {
      return new THREE.MeshStandardMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        roughness: 0.82,
        metalness: 0.04,
      });
    },

    applyVariantTexture(
      material: THREE.MeshStandardMaterial,
      channel: "albedo" | "normal" | "roughness",
      texture: THREE.Texture,
    ): void {
      if (channel === "albedo") {
        material.map = texture;
        material.color.set("#ffffff");
      } else if (channel === "normal") {
        material.normalMap = texture;
        material.normalScale.set(0.85, 0.85);
      } else {
        material.roughnessMap = texture;
        material.roughness = 1.0;
      }
      material.needsUpdate = true;
    },

    applyDecalTexture(
      material: THREE.MeshStandardMaterial,
      texture: THREE.Texture,
      opacity: number,
    ): void {
      material.map = texture;
      material.opacity = opacity;
      material.needsUpdate = true;
    },
  };
