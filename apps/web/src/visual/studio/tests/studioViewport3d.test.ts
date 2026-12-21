import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import {
  applyWireframeToScene,
  collectModelMetrics,
  hasWireframe,
} from "../viewport/modelMetrics.ts";
import { createStudioQaBridge, registerStudioQaBridge } from "../viewport/studioQaBridge.ts";
import type { StudioQaBridge } from "../viewport/types.ts";

describe("StudioViewport3D — modelMetrics", () => {
  it("identifica materiais com suporte a wireframe via hasWireframe", () => {
    const standard = new THREE.MeshStandardMaterial();
    const basic = new THREE.MeshBasicMaterial();
    const shadow = new THREE.ShadowMaterial();

    assert.equal(hasWireframe(standard), true);
    assert.equal(hasWireframe(basic), true);
    assert.equal(hasWireframe(shadow), false);
    assert.equal(hasWireframe({ wireframe: true }), false);
    assert.equal(hasWireframe(null), false);

    standard.dispose();
    basic.dispose();
    shadow.dispose();
  });

  it("aplica e remove wireframe em materiais simples e arrays de materiais na cena", () => {
    const root = new THREE.Group();
    const matSingle = new THREE.MeshStandardMaterial({ wireframe: false });
    const matA = new THREE.MeshBasicMaterial({ wireframe: false });
    const matB = new THREE.MeshStandardMaterial({ wireframe: false });
    const matShadow = new THREE.ShadowMaterial();

    const mesh1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matSingle);
    const mesh2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [matA, matB, matShadow]);
    root.add(mesh1, mesh2);

    applyWireframeToScene(root, true);
    assert.equal(matSingle.wireframe, true);
    assert.equal(matA.wireframe, true);
    assert.equal(matB.wireframe, true);

    applyWireframeToScene(root, false);
    assert.equal(matSingle.wireframe, false);
    assert.equal(matA.wireframe, false);
    assert.equal(matB.wireframe, false);

    mesh1.geometry.dispose();
    mesh2.geometry.dispose();
    matSingle.dispose();
    matA.dispose();
    matB.dispose();
    matShadow.dispose();
  });

  it("coleta métricas de malhas visíveis, triângulos indexados/não-indexados e ossos rastreados", () => {
    const root = new THREE.Group();

    const indexedGeom = new THREE.BufferGeometry();
    indexedGeom.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3),
    );
    indexedGeom.setIndex([0, 1, 2, 2, 1, 3]); // 2 triângulos
    const visibleIndexed = new THREE.Mesh(indexedGeom, new THREE.MeshBasicMaterial());

    const nonIndexedGeom = new THREE.BufferGeometry();
    nonIndexedGeom.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
    ); // 1 triângulo
    const visibleNonIndexed = new THREE.Mesh(nonIndexedGeom, new THREE.MeshBasicMaterial());

    const hiddenMesh = new THREE.Mesh(nonIndexedGeom, new THREE.MeshBasicMaterial());
    hiddenMesh.visible = false;

    const boneRightHand = new THREE.Bone();
    boneRightHand.name = "RightHand";
    const boneHead = new THREE.Bone();
    boneHead.name = "Head";
    const boneFoot = new THREE.Bone();
    boneFoot.name = "LeftFoot";

    root.add(visibleIndexed, visibleNonIndexed, hiddenMesh, boneRightHand, boneHead, boneFoot);

    const metrics = collectModelMetrics(root);
    assert.equal(metrics.meshCount, 2);
    assert.equal(metrics.triangleCount, 3);
    assert.equal(metrics.boneCount, 3);
    assert.deepEqual(metrics.foundBones, ["Head", "RightHand"]);

    indexedGeom.dispose();
    nonIndexedGeom.dispose();
    (visibleIndexed.material as THREE.Material).dispose();
    (visibleNonIndexed.material as THREE.Material).dispose();
    (hiddenMesh.material as THREE.Material).dispose();
  });
});

describe("StudioViewport3D — studioQaBridge", () => {
  it("expõe getInfo, seekFraction e focusHand com foco em socket e fallback para osso", () => {
    const scene = new THREE.Group();
    const rightHand = new THREE.Bone();
    rightHand.name = "RightHand";
    rightHand.position.set(1, 2, 3);
    const rightSocket = new THREE.Object3D();
    rightSocket.name = "RightHandSocket";
    rightSocket.position.set(0.2, 0.1, 0);
    rightHand.add(rightSocket);

    const leftHand = new THREE.Bone();
    leftHand.name = "LeftHand";
    leftHand.position.set(-1, 1.5, 0.5);

    const thumb = new THREE.Bone();
    thumb.name = "RightHandThumb1";
    const spine = new THREE.Bone();
    spine.name = "Spine";
    scene.add(rightHand, leftHand, thumb, spine);

    const clip = new THREE.AnimationClip("atacar_sword_1h", 2.0, [
      new THREE.NumberKeyframeTrack(".position[x]", [0, 2], [0, 1]),
    ]);
    const mixer = new THREE.AnimationMixer(scene);
    const action = mixer.clipAction(clip);
    action.play();
    action.paused = true;

    const camera = new THREE.PerspectiveCamera();
    const controlsTarget = new THREE.Vector3();
    let controlsUpdates = 0;
    const controls = {
      target: controlsTarget,
      update: () => {
        controlsUpdates += 1;
      },
    };

    const progressEvents: { time: number; duration: number }[] = [];
    const bridge = createStudioQaBridge({
      modelId: "ann",
      getScene: () => scene,
      getMixer: () => mixer,
      getActiveAction: () => action,
      getCamera: () => camera,
      getControls: () => controls,
      onProgress: (time, duration) => {
        progressEvents.push({ time, duration });
      },
    });

    const initialInfo = bridge.getInfo();
    assert.equal(initialInfo.modelId, "ann");
    assert.equal(initialInfo.clip, "atacar_sword_1h");
    assert.equal(initialInfo.duration, 2);
    assert.deepEqual(initialInfo.bones, [
      "LeftHand",
      "RightHand",
      "RightHandSocket",
      "RightHandThumb1",
    ]);

    assert.equal(bridge.seekFraction(0.5), true);
    assert.equal(action.time, 1);
    assert.equal(action.paused, true);
    assert.deepEqual(progressEvents.at(-1), { time: 1, duration: 2 });

    // Clamping fora do intervalo [0, 1]
    assert.equal(bridge.seekFraction(2.5), true);
    assert.equal(action.time, 2);
    assert.equal(bridge.seekFraction(-0.5), true);
    assert.equal(action.time, 0);

    // Prefere RightHandSocket quando existe
    const rightFocus = bridge.focusHand("Right", "front", 0.5);
    assert.equal(rightFocus.ok, true);
    assert.equal(rightFocus.bone, "RightHandSocket");
    assert.deepEqual(rightFocus.target, [1.2, 2.1, 3]);
    assert.equal(controlsUpdates, 1);
    assert.ok(camera.position.distanceTo(controlsTarget) > 0.49);

    // Faz fallback para LeftHand quando LeftHandSocket não existe
    const leftFocus = bridge.focusHand("Left", "iso", 0.4);
    assert.equal(leftFocus.ok, true);
    assert.equal(leftFocus.bone, "LeftHand");
    assert.deepEqual(leftFocus.target, [-1, 1.5, 0.5]);
    assert.equal(controlsUpdates, 2);

    mixer.stopAllAction();
    mixer.uncacheRoot(scene);
  });

  it("trata ausência de cena/ação e registra/remove __STUDIO_QA__ sem sobrescrever outro modelo", () => {
    const camera = new THREE.PerspectiveCamera();
    const emptyBridge = createStudioQaBridge({
      modelId: "silas",
      getScene: () => null,
      getMixer: () => null,
      getActiveAction: () => null,
      getCamera: () => camera,
      getControls: () => null,
      onProgress: () => {},
    });

    assert.deepEqual(emptyBridge.getInfo(), {
      modelId: "silas",
      clip: null,
      time: 0,
      duration: 0,
      bones: [],
    });
    assert.equal(emptyBridge.seekFraction(0.5), false);
    assert.deepEqual(emptyBridge.focusHand("Right", "front"), { ok: false });

    const fakeWindow: { __STUDIO_QA__?: StudioQaBridge } = {};
    const cleanupSilas = registerStudioQaBridge(emptyBridge, fakeWindow);
    assert.equal(fakeWindow.__STUDIO_QA__, emptyBridge);

    // Se outro modelo assumir a bridge, o cleanup do anterior não deve apagá-lo
    const otherBridge = createStudioQaBridge({
      modelId: "baldric",
      getScene: () => null,
      getMixer: () => null,
      getActiveAction: () => null,
      getCamera: () => camera,
      getControls: () => null,
      onProgress: () => {},
    });
    const cleanupBaldric = registerStudioQaBridge(otherBridge, fakeWindow);
    cleanupSilas();
    assert.equal(fakeWindow.__STUDIO_QA__, otherBridge);

    cleanupBaldric();
    assert.equal(fakeWindow.__STUDIO_QA__, undefined);
  });
});

describe("StudioViewport3D e DebugStudio.module.css — integridade de contratos", () => {
  it("mantém StudioViewport3D.tsx como shell fino com todos os exports públicos preservados", () => {
    const viewportSrc = readFileSync(
      fileURLToPath(new URL("../StudioViewport3D.tsx", import.meta.url)),
      "utf8",
    );
    const lineCount = viewportSrc.split("\n").length;

    assert.ok(
      lineCount <= 120,
      `StudioViewport3D.tsx deve permanecer enxuto (<= 120 LOC), encontrado ${lineCount}`,
    );
    assert.ok(viewportSrc.includes("export function StudioViewport3D"));
    assert.ok(viewportSrc.includes("StudioViewport3DProps"));
    assert.ok(viewportSrc.includes("StudioQaBridge"));
    assert.ok(viewportSrc.includes("StudioCanvasErrorBoundary"));
    assert.ok(viewportSrc.includes("StudioLights"));
    assert.ok(viewportSrc.includes("StudioCharacterStage"));
    assert.ok(viewportSrc.includes("CameraRig"));
  });

  it("modulariza DebugStudio.module.css via @import preservando 100% das classes consumidas", () => {
    const moduleCssPath = fileURLToPath(new URL("../DebugStudio.module.css", import.meta.url));
    const moduleCss = readFileSync(moduleCssPath, "utf8");
    const importMatches = [...moduleCss.matchAll(/@import\s+"(\.\/styles\/[^"]+\.css)";/g)];

    assert.ok(
      importMatches.length >= 4,
      `DebugStudio.module.css deve importar os parciais temáticos em ./styles/, encontrados ${importMatches.length}`,
    );

    const combinedCss = importMatches
      .map((match) =>
        readFileSync(fileURLToPath(new URL(`../${match[1]}`, import.meta.url)), "utf8"),
      )
      .join("\n");

    const definedClasses = new Set(
      [...combinedCss.matchAll(/\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)].map((m) => m[1]),
    );

    const consumerFiles = [
      "../DebugStudio.tsx",
      "../PipelineQaAnimations.tsx",
      "../PipelineQaCards.tsx",
      "../PipelineQaPanel.tsx",
      "../components/StudioLoadoutBar.tsx",
      "../components/StudioModelSidebar.tsx",
      "../components/StudioTelemetryCard.tsx",
      "../components/StudioTopBar.tsx",
      "../components/StudioViewport.tsx",
    ];

    const missingClasses: string[] = [];
    for (const relPath of consumerFiles) {
      const src = readFileSync(fileURLToPath(new URL(relPath, import.meta.url)), "utf8");
      for (const match of src.matchAll(/\bstyles\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)) {
        const className = match[1];
        if (!definedClasses.has(className)) {
          missingClasses.push(`${relPath}:${className}`);
        }
      }
    }

    assert.deepEqual(missingClasses, []);
  });
});
