import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { getCachedGltf, getCachedGltfPromise, setCachedGltfPromise } from "./assetCache.ts";

let sharedLoader: GLTFLoader | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

/**
 * Resolve o caminho local do decoder Draco respeitando `BASE_URL` do Vite.
 * Seguro para execução em testes Node (`tsx --test`) onde `import.meta.env` pode não existir.
 */
export function resolveDracoDecoderPath(baseUrl?: string): string {
  const envBase =
    import.meta !== undefined &&
    typeof (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL === "string"
      ? (import.meta as { env: { BASE_URL: string } }).env.BASE_URL
      : "/";
  const rawBase = baseUrl ?? envBase;
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  return `${normalizedBase}draco/`;
}

export function getSharedGltfLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath(resolveDracoDecoderPath());
    const cores =
      typeof navigator !== "undefined" && typeof navigator.hardwareConcurrency === "number"
        ? navigator.hardwareConcurrency
        : 4;
    sharedDracoLoader.setWorkerLimit(Math.min(8, Math.max(4, cores - 2)));
    sharedLoader.setDRACOLoader(sharedDracoLoader);
  }
  return sharedLoader;
}

/**
 * Carrega um arquivo GLB usando cache de promessas compartilhado.
 * Múltiplos componentes solicitando o mesmo URL compartilham uma única requisição HTTP e parse.
 */
export function loadGltfAsset(url: string): Promise<GLTF> {
  const existing = getCachedGltfPromise(url);
  if (existing) {
    return existing;
  }

  const loader = getSharedGltfLoader();
  const promise = new Promise<GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
  setCachedGltfPromise(url, promise);
  return promise;
}

export function getLoadedGltfSync(url: string): GLTF | undefined {
  return getCachedGltf(url);
}

/**
 * Clona uma cena GLTF preservando esqueletos (SkinnedMesh) de forma independente
 * via SkeletonUtils.clone para que cada instância tenha seu próprio AnimationMixer.
 */
export function cloneSkinnedGltfScene(
  gltf: GLTF,
  options?: { readonly castShadow?: boolean; readonly receiveShadow?: boolean },
): THREE.Object3D {
  const castShadow = options?.castShadow ?? true;
  const receiveShadow = options?.receiveShadow ?? true;
  const cloned = cloneSkinned(gltf.scene);
  cloned.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = castShadow;
      node.receiveShadow = receiveShadow;
    }
  });
  return cloned;
}

/**
 * Retorna sincronamente uma cena clonada e animações quando os GLBs já foram
 * pré-carregados no cache global. Evita flashes de fallback procedural no spawn.
 */
export function getLoadedModelWithAnimationsSync(
  modelUrl: string,
  animationUrl?: string,
): {
  readonly scene: THREE.Object3D;
  readonly animations: readonly THREE.AnimationClip[];
} | null {
  const modelGltf = getLoadedGltfSync(modelUrl);
  if (!modelGltf) return null;

  const hasAnimUrl = animationUrl !== undefined && animationUrl.length > 0;
  const animGltf = hasAnimUrl ? getLoadedGltfSync(animationUrl) : undefined;
  if (hasAnimUrl && !animGltf) return null;

  const scene = cloneSkinnedGltfScene(modelGltf);
  const animations =
    animGltf && animGltf.animations.length > 0 ? animGltf.animations : modelGltf.animations;
  return { scene, animations };
}

/**
 * Carrega em paralelo um modelo GLB e seu arquivo separado de animações (quando houver).
 */
export async function loadModelWithAnimations(
  modelUrl: string,
  animationUrl?: string,
): Promise<{
  readonly scene: THREE.Object3D;
  readonly animations: readonly THREE.AnimationClip[];
}> {
  const [modelGltf, animGltf] = await Promise.all([
    loadGltfAsset(modelUrl),
    animationUrl !== undefined && animationUrl.length > 0
      ? loadGltfAsset(animationUrl).catch(() => null)
      : Promise.resolve(null),
  ]);

  const scene = cloneSkinnedGltfScene(modelGltf);
  const animations =
    animGltf && animGltf.animations.length > 0 ? animGltf.animations : modelGltf.animations;

  return { scene, animations };
}

/**
 * Descarta apenas recursos locais clonados quando necessário (sem destruir geometrias
 * compartilhadas no cache global).
 */
export function detachClonedScene(root: THREE.Object3D): void {
  root.removeFromParent();
}
