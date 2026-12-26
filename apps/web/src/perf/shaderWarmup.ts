import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { loadGltfAsset } from "../visual/assets/assetLoader.ts";
import { resolveEntryUrls } from "../visual/assets/assetRegistry.ts";
import { ENEMY_MANIFEST } from "../visual/assets/manifestCharacters.ts";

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
  readonly waitFrames?: (frames: number) => Promise<void>;
}

export interface WarmupRendererLike {
  readonly isWebGPURenderer?: boolean;
  readonly backend?: {
    readonly isWebGPUBackend?: boolean;
    readonly isWebGLBackend?: boolean;
  };
  readonly compile: (scene: THREE.Scene, camera: THREE.Camera) => unknown;
  readonly compileAsync?: (scene: THREE.Scene, camera: THREE.Camera) => Promise<unknown>;
}

const WARMUP_OFFSCREEN_Y = -120;
const WARMUP_MICRO_SCALE = 0.0001;

function isWebGpuRenderer(gl: WarmupRendererLike): boolean {
  return (
    gl.isWebGPURenderer === true ||
    gl.backend?.isWebGPUBackend === true ||
    gl.backend?.isWebGLBackend === true
  );
}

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

export function buildWarmupProceduralGroup(useNodeMaterial = false): {
  readonly group: THREE.Group;
  readonly dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "shader-warmup-procedural";
  group.position.set(0, WARMUP_OFFSCREEN_Y, 0);
  group.scale.setScalar(WARMUP_MICRO_SCALE);

  const sharedBox = new THREE.BoxGeometry(1, 1, 1);
  const sharedCylinder = new THREE.CylinderGeometry(0.18, 0.2, 0.07, 12);
  const sharedLineGeom = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1, 0, 0),
  ]);
  const trailWarmupMaterial: THREE.Material = useNodeMaterial
    ? new MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      })
    : new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });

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
    // Warmup de pipeline para overlays de navegação (Mover / alcance / borda de zona)
    new THREE.MeshBasicMaterial({
      color: 0x4cc990,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    // Warmup de pipeline para efeitos aditivos/TSL (substitui o antigo ShaderMaterial GLSL)
    trailWarmupMaterial,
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

  // Warmup de pipeline para fichas dinâmicas como Barulho (BoardToken3D sem castShadow)
  const tokenMaterial = new THREE.MeshStandardMaterial({
    color: 0xe87a38,
    roughness: 0.6,
    metalness: 0.35,
  });
  const tokenMesh = new THREE.Mesh(sharedCylinder, tokenMaterial);
  tokenMesh.frustumCulled = false;
  tokenMesh.castShadow = false;
  tokenMesh.receiveShadow = true;
  group.add(tokenMesh);

  // Warmup de pipeline para linhas de prévia de rota e linha de visão (NavigationLayer)
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x4cc990,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const lineObj = new THREE.Line(sharedLineGeom, lineMaterial);
  lineObj.frustumCulled = false;
  group.add(lineObj);

  const dispose = (): void => {
    group.clear();
    sharedBox.dispose();
    sharedCylinder.dispose();
    sharedLineGeom.dispose();
    tokenMaterial.dispose();
    lineMaterial.dispose();
    for (const mat of materials) {
      mat.dispose();
    }
  };

  return { group, dispose };
}

function defaultWaitAnimationFrames(frames: number): Promise<void> {
  if (typeof requestAnimationFrame !== "function" || frames <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(() => {
        step(remaining - 1);
      });
    };
    step(frames);
  });
}

async function compileGroupInScene(
  gl: WarmupRendererLike,
  scene: THREE.Scene,
  camera: THREE.Camera,
  group: THREE.Group,
  isCancelled: () => boolean,
  waitFrames: (frames: number) => Promise<void>,
): Promise<boolean> {
  if (isCancelled()) return false;
  scene.add(group);
  try {
    // No WebGPURenderer, chamar compile()/compileAsync() em paralelo ao render loop do R3F
    // pode deixar pipelineData.pipeline undefined no frame seguinte. Em vez disso, mantemos
    // o grupo micro-escalado fora de tela por 1 frame real do render loop (ainda sob o
    // overlay de carregamento) para que o WebGPU compile todos os shaders WGSL e pipelines
    // com segurança antes da primeira ação do jogador.
    if (isWebGpuRenderer(gl)) {
      await waitFrames(1);
      return !isCancelled();
    }
    gl.compile(scene, camera);
    return !isCancelled();
  } catch {
    return false;
  } finally {
    scene.remove(group);
  }
}

export async function warmupBoardShaders(
  gl: WarmupRendererLike,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: ShaderWarmupOptions = {},
): Promise<ShaderWarmupResult> {
  const isCancelled = options.isCancelled ?? (() => false);
  const preloadGltf = options.preloadGltf ?? true;
  const loader = options.loadAsset ?? loadGltfAsset;
  const waitFrames = options.waitFrames ?? defaultWaitAnimationFrames;

  // Inicia o carregamento dos GLBs de inimigos em paralelo com o warmup procedural
  const assets = preloadGltf ? collectWarmupEnemyAssetUrls() : [];
  const animationUrls = new Set<string>();
  for (const item of assets) {
    if (item.animationUrl !== undefined && item.animationUrl.length > 0) {
      animationUrls.add(item.animationUrl);
    }
  }
  const gltfLoadPromise = preloadGltf
    ? Promise.all([
        Promise.allSettled(assets.map((item) => loader(item.modelUrl))),
        Promise.allSettled([...animationUrls].map((url) => loader(url))),
      ])
    : null;

  const { group: proceduralGroup, dispose } = buildWarmupProceduralGroup(isWebGpuRenderer(gl));
  let proceduralCompiled = false;
  try {
    proceduralCompiled = await compileGroupInScene(
      gl,
      scene,
      camera,
      proceduralGroup,
      isCancelled,
      waitFrames,
    );
  } finally {
    dispose();
  }

  if (!preloadGltf || gltfLoadPromise === null || isCancelled()) {
    return { proceduralCompiled, gltfModelsPreloaded: 0, gltfModelsCompiled: 0 };
  }

  const [modelResults] = await gltfLoadPromise;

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
    gltfModelsPreloaded > 0
      ? await compileGroupInScene(gl, scene, camera, gltfGroup, isCancelled, waitFrames)
      : false;
  gltfGroup.clear();

  return {
    proceduralCompiled,
    gltfModelsPreloaded,
    gltfModelsCompiled: compiled ? gltfModelsPreloaded : 0,
  };
}

/**
 * Aquece em segundo plano (pós-`isSceneReady`) os shaders WebGPU dos 5 arquétipos
 * base de inimigos, 1 modelo por vez com folga entre frames para não gerar stutter
 * no gameplay nem travar o loading inicial.
 */
export async function warmupEnemyGltfModelsStaggered(
  gl: WarmupRendererLike,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: ShaderWarmupOptions & { readonly delayBetweenModelsMs?: number } = {},
): Promise<{ readonly gltfModelsPreloaded: number; readonly gltfModelsCompiled: number }> {
  const isCancelled = options.isCancelled ?? (() => false);
  const loader = options.loadAsset ?? loadGltfAsset;
  const waitFrames = options.waitFrames ?? defaultWaitAnimationFrames;
  const delayMs = options.delayBetweenModelsMs ?? 140;

  const assets = collectWarmupEnemyAssetUrls();
  const loadedAnimUrls = new Set<string>();

  let gltfModelsPreloaded = 0;
  let gltfModelsCompiled = 0;

  const warmOne = async (item: WarmupAssetUrls): Promise<void> => {
    if (isCancelled()) return;
    let loaded: WarmupGltfLike | null = null;
    try {
      loaded = await loader(item.modelUrl);
    } catch {
      loaded = null;
    }
    if (loaded === null || isCancelled()) return;
    gltfModelsPreloaded += 1;

    const singleGroup = new THREE.Group();
    singleGroup.name = `shader-warmup-enemy-${item.id}`;
    singleGroup.position.set(0, WARMUP_OFFSCREEN_Y, 0);
    singleGroup.scale.setScalar(WARMUP_MICRO_SCALE);
    const cloned = cloneSkinned(loaded.scene);
    cloned.traverse(configureWarmupNode);
    singleGroup.add(cloned);

    const ok = await compileGroupInScene(gl, scene, camera, singleGroup, isCancelled, waitFrames);
    singleGroup.clear();
    if (ok) {
      gltfModelsCompiled += 1;
    }

    if (
      item.animationUrl !== undefined &&
      item.animationUrl.length > 0 &&
      !loadedAnimUrls.has(item.animationUrl) &&
      !isCancelled()
    ) {
      loadedAnimUrls.add(item.animationUrl);
      void loader(item.animationUrl).catch(() => {
        /* ignora falha silenciosamente em segundo plano */
      });
    }

    if (delayMs > 0 && !isCancelled()) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, delayMs);
      });
    }
  };

  await assets.reduce<Promise<void>>(
    (chain, item) => chain.then(() => warmOne(item)),
    Promise.resolve(),
  );

  return { gltfModelsPreloaded, gltfModelsCompiled };
}
