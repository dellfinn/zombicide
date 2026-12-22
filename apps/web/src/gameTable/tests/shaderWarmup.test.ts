import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  buildWarmupProceduralGroup,
  collectWarmupEnemyAssetUrls,
  warmupBoardShaders,
} from "../../perf/shaderWarmup.ts";

test("collectWarmupEnemyAssetUrls deduplicates models and covers core zombie archetypes without eager-loading all variants", () => {
  const urls = collectWarmupEnemyAssetUrls("/");
  const ids = new Set(urls.map((item) => item.id));
  assert.equal(
    urls.length,
    5,
    "deve pré-aquecer apenas os 5 arquétipos base para manter o boot leve",
  );
  assert.ok(ids.has("lerdo"), "deve incluir lerdo");
  assert.ok(ids.has("corredor"), "deve incluir corredor");
  assert.ok(ids.has("balofo"), "deve incluir balofo");
  assert.ok(ids.has("abominacao"), "deve incluir abominacao");
  assert.ok(ids.has("necromante"), "deve incluir necromante");

  const uniqueModelUrls = new Set(urls.map((item) => item.modelUrl));
  assert.equal(uniqueModelUrls.size, urls.length);
  for (const item of urls) {
    assert.ok(item.modelUrl.endsWith(".glb"), `esperava .glb em ${item.modelUrl}`);
  }
});

test("buildWarmupProceduralGroup creates offscreen frustum-unclipped warmup meshes and disposes cleanly", () => {
  const { group, dispose } = buildWarmupProceduralGroup();
  assert.ok(group.children.length >= 7, "deve incluir materiais de inimigos e efeitos VFX");
  assert.ok(group.position.y < -50, "deve ficar fora da visão da câmera");
  for (const child of group.children) {
    assert.equal(child.frustumCulled, false);
  }
  dispose();
  assert.equal(group.children.length, 0);
});

test("warmupBoardShaders compiles procedural and preloaded GLTF scenes without leaking scene children", async () => {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  let compileCalls = 0;
  let compiledMeshesPeak = 0;

  const fakeGl = {
    compile(targetScene: THREE.Object3D): Set<THREE.Material> {
      compileCalls += 1;
      let count = 0;
      targetScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) count += 1;
      });
      compiledMeshesPeak = Math.max(compiledMeshesPeak, count);
      return new Set<THREE.Material>();
    },
  };

  const fakeGltfScene = new THREE.Group();
  fakeGltfScene.add(
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()),
  );

  const result = await warmupBoardShaders(fakeGl, scene, camera, {
    preloadGltf: true,
    loadAsset: () => Promise.resolve({ scene: fakeGltfScene }),
  });

  assert.equal(result.proceduralCompiled, true);
  assert.ok(result.gltfModelsPreloaded >= 5);
  assert.equal(result.gltfModelsCompiled, result.gltfModelsPreloaded);
  assert.equal(compileCalls, 2);
  assert.ok(compiledMeshesPeak >= 7);
  assert.equal(scene.children.length, 0, "não deve deixar grupos temporários na cena");
});

test("warmupBoardShaders warms up WebGPU pipelines via render-loop frames without calling gl.compile()", async () => {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  let compileCalls = 0;
  const observedChildCountsDuringFrames: number[] = [];

  const fakeWebGpuGl = {
    isWebGPURenderer: true,
    compile(): Set<THREE.Material> {
      compileCalls += 1;
      return new Set<THREE.Material>();
    },
  };

  const fakeGltfScene = new THREE.Group();
  fakeGltfScene.add(
    new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()),
  );

  const result = await warmupBoardShaders(fakeWebGpuGl, scene, camera, {
    preloadGltf: true,
    loadAsset: () => Promise.resolve({ scene: fakeGltfScene }),
    waitFrames: (frames) => {
      assert.ok(frames >= 1);
      observedChildCountsDuringFrames.push(scene.children.length);
      return Promise.resolve();
    },
  });

  assert.equal(result.proceduralCompiled, true);
  assert.equal(result.gltfModelsPreloaded, 5);
  assert.equal(result.gltfModelsCompiled, 5);
  assert.equal(compileCalls, 0, "não deve chamar gl.compile() no WebGPURenderer");
  assert.deepEqual(
    observedChildCountsDuringFrames,
    [1, 1],
    "deve montar os grupos de warmup na cena durante os frames do render loop",
  );
  assert.equal(scene.children.length, 0, "deve remover os grupos temporários após o warmup");
});
