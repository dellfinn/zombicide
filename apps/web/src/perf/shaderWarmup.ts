import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadGltfAsset } from "../visual/assets/assetLoader.ts";
import { resolveEntryUrls } from "../visual/assets/assetRegistry.ts";
import { ENEMY_MANIFEST } from "../visual/assets/manifestCharacters.ts";
import {
  EVENT_TRAIL_FRAGMENT_SHADER,
  EVENT_TRAIL_VERTEX_SHADER,
} from "../visual/effects/eventTrailShaders.ts";

export interface WarmupAssetUrls {
  readonly id: string;
  readonly modelUrl: string;
  readonly animationUrl?: string;
}

export interface ShaderWarmupResult {
  readonly proceduralCompiled: boolean;
  readonly gltfModelsPreloaded: number;
  readonly gltfModelsCompiled: number;
}

export interface WarmupGltfLike {
  readonly scene: THREE.Object3D;
}

export interface ShaderWarmupOptions {
  readonly isCancelled?: () => boolean;
  readonly preloadGltf?: boolean;
  readonly loadAsset?: (url: string) => Promise<WarmupGltfLike>;
}

const WARMUP_OFFSCREEN_Y = -120;
const WARMUP_MICRO_SCALE = 0.0001;

export function collectWarmupEnemyAssetUrls(baseUrl?: string): readonly WarmupAssetUrls[] {
  const seenModels = new Set<string>();
  const results: WarmupAssetUrls[] = [];
  for (const [id, entry] of Object.entries(ENEMY_MANIFEST)) {
    if (entry.category !== "enemy") continue;
    const urls = resolveEntryUrls(entry, baseUrl);
    if (seenModels.has(urls.modelUrl)) continue;
    seenModels.add(urls.modelUrl);
    results.push({ id, modelUrl: urls.modelUrl, animationUrl: urls.animationUrl });
  }
  return results;
}

function configureWarmupNode(node: THREE.Object3D): void {
  node.frustumCulled = false;
  if (node instanceof THREE.Mesh) {
    node.castShadow = true;
    node.receiveShadow = true;
  }
}

export function buildWarmupProceduralGroup(): {
  readonly group: THREE.Group;
  readonly dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "shader-warmup-procedural";
  group.position.set(0, WARMUP_OFFSCREEN_Y, 0);
  group.scale.setScalar(WARMUP_MICRO_SCALE);

  const sharedBox = new THREE.BoxGeometry(1, 1, 1);
  const materials: THREE.Material[] = [
    // Materiais procedurais de inimigos (plinth/skin/garment/accent, eyeGlow, targetRing, hitCollider)
    new THREE.MeshStandardMaterial({
      color: 0x6b7c5e,
      roughness: 0.85,
      metalness: 0.08,
      flatShading: true,
    }),
    new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: 0xd9f99d,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.1,
    }),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
    // Shaders de EventEffects (trilha de onda/combate e partículas)
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      uniforms: { head: { value: 0.5 } },
      vertexShader: EVENT_TRAIL_VERTEX_SHADER,
      fragmentShader: EVENT_TRAIL_FRAGMENT_SHADER,
    }),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      toneMapped: true,
    }),
  ];

  for (const mat of materials) {
    const mesh = new THREE.Mesh(sharedBox, mat);
    configureWarmupNode(mesh);
    group.add(mesh);
  }

  const dispose = (): void => {
    group.clear();
    sharedBox.dispose();
    for (const mat of materials) {
      mat.dispose();
    }
  };

  return { group, dispose };
}

function compileGroupInScene(
  gl: Pick<THREE.WebGLRenderer, "compile">,
  scene: THREE.Scene,
  camera: THREE.Camera,
  group: THREE.Group,
): boolean {
  scene.add(group);
  try {
    gl.compile(scene, camera);
    return true;
  } catch {
    return false;
  } finally {
    scene.remove(group);
  }
}

export async function warmupBoardShaders(
  gl: Pick<THREE.WebGLRenderer, "compile">,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: ShaderWarmupOptions = {},
): Promise<ShaderWarmupResult> {
  const isCancelled = options.isCancelled ?? (() => false);
  const preloadGltf = options.preloadGltf ?? true;
  const loader = options.loadAsset ?? loadGltfAsset;

  const { group: proceduralGroup, dispose } = buildWarmupProceduralGroup();
  let proceduralCompiled = false;
  try {
    proceduralCompiled = compileGroupInScene(gl, scene, camera, proceduralGroup);
  } finally {
    dispose();
  }

  if (!preloadGltf || isCancelled()) {
    return { proceduralCompiled, gltfModelsPreloaded: 0, gltfModelsCompiled: 0 };
  }

  const assets = collectWarmupEnemyAssetUrls();
  const animationUrls = new Set<string>();
  for (const item of assets) {
    if (item.animationUrl !== undefined && item.animationUrl.length > 0) {
      animationUrls.add(item.animationUrl);
    }
  }

  const [modelResults] = await Promise.all([
    Promise.allSettled(assets.map((item) => loader(item.modelUrl))),
    Promise.allSettled([...animationUrls].map((url) => loader(url))),
  ]);

  if (isCancelled()) {
    return { proceduralCompiled, gltfModelsPreloaded: 0, gltfModelsCompiled: 0 };
  }

  const gltfGroup = new THREE.Group();
  gltfGroup.name = "shader-warmup-enemies-gltf";
  gltfGroup.position.set(0, WARMUP_OFFSCREEN_Y, 0);
  gltfGroup.scale.setScalar(WARMUP_MICRO_SCALE);

  let gltfModelsPreloaded = 0;
  for (const outcome of modelResults) {
    if (outcome.status !== "fulfilled") continue;
    gltfModelsPreloaded += 1;
    const cloned = cloneSkinned(outcome.value.scene);
    cloned.traverse(configureWarmupNode);
    gltfGroup.add(cloned);
  }

  const compiled =
    gltfModelsPreloaded > 0 ? compileGroupInScene(gl, scene, camera, gltfGroup) : false;
  gltfGroup.clear();

  return {
    proceduralCompiled,
    gltfModelsPreloaded,
    gltfModelsCompiled: compiled ? gltfModelsPreloaded : 0,
  };
}
