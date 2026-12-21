import * as THREE from "three";
import type { LoadedTextureAsset } from "./types";
import {
  createBoardTextureCache,
  type BoardTextureCache,
  type TextureLoaderFn,
} from "./textureCache";

export interface ThreeTextureLoaderOptions {
  readonly anisotropy?: number;
  readonly crossOrigin?: string;
}

function extractImageDimensions(image: unknown): {
  readonly width: number;
  readonly height: number;
} {
  if (typeof image === "object" && image !== null) {
    const candidate = image as {
      naturalWidth?: unknown;
      naturalHeight?: unknown;
      width?: unknown;
      height?: unknown;
    };
    const w =
      typeof candidate.naturalWidth === "number" && candidate.naturalWidth > 0
        ? candidate.naturalWidth
        : typeof candidate.width === "number" && candidate.width > 0
          ? candidate.width
          : 1;
    const h =
      typeof candidate.naturalHeight === "number" && candidate.naturalHeight > 0
        ? candidate.naturalHeight
        : typeof candidate.height === "number" && candidate.height > 0
          ? candidate.height
          : 1;
    return { width: w, height: h };
  }
  return { width: 1, height: 1 };
}

/**
 * Cria um carregador de `THREE.Texture` com espaço de cor sRGB, clamp-to-edge
 * e extração das dimensões naturais da imagem (sem esticar recortes parciais).
 */
export function createThreeTextureLoader(
  options?: ThreeTextureLoaderOptions,
): TextureLoaderFn<THREE.Texture> {
  const anisotropy = options?.anisotropy ?? 8;
  const crossOrigin = options?.crossOrigin ?? "anonymous";

  return (textureRef: string): Promise<LoadedTextureAsset<THREE.Texture>> =>
    new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin(crossOrigin);
      loader.load(
        textureRef,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.wrapS = THREE.ClampToEdgeWrapping;
          texture.wrapT = THREE.ClampToEdgeWrapping;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.anisotropy = anisotropy;
          texture.generateMipmaps = true;
          texture.needsUpdate = true;

          const { width, height } = extractImageDimensions(texture.image);
          resolve({
            texture,
            naturalWidth: width,
            naturalHeight: height,
          });
        },
        undefined,
        (err) => {
          const message =
            err instanceof Error ? err.message : `Falha ao carregar textura: ${textureRef}`;
          reject(new Error(message));
        },
      );
    });
}

/**
 * Cria um `BoardTextureCache<THREE.Texture>` pronto para uso no `<Canvas>` R3F.
 */
export function createThreeBoardTextureCache(
  options?: ThreeTextureLoaderOptions,
): BoardTextureCache<THREE.Texture> {
  return createBoardTextureCache<THREE.Texture>({
    loader: createThreeTextureLoader(options),
  });
}
