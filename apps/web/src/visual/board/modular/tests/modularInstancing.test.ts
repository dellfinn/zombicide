import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import type { EdgeTransitionTransform } from "../layoutMath.ts";
import {
  buildEdgeTransitionBatches,
  buildStaticInstancedMesh,
  composeStaticMatrix,
} from "../modularInstancing.ts";

describe("modularInstancing", () => {
  it("composeStaticMatrix aplica posição, rotação e escala determinísticas", () => {
    const matrix = composeStaticMatrix({
      position: [2, 0.5, -3],
      rotation: [0, Math.PI / 2, 0],
      scale: [4, 2, 1],
    });
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    matrix.decompose(pos, quat, scl);

    assert.ok(Math.abs(pos.x - 2) < 1e-5);
    assert.ok(Math.abs(pos.y - 0.5) < 1e-5);
    assert.ok(Math.abs(pos.z + 3) < 1e-5);
    assert.ok(Math.abs(scl.x - 4) < 1e-5);
    assert.ok(Math.abs(scl.y - 2) < 1e-5);
    assert.ok(Math.abs(scl.z - 1) < 1e-5);
  });

  it("buildEdgeTransitionBatches agrupa transições por materialKey e castShadow e ignora seamless-blend", () => {
    const transforms: EdgeTransitionTransform[] = [
      {
        edgeKey: "e-seamless",
        kind: "seamless-blend",
        axis: "horizontal",
        direction: "north",
        position: [0, 0, 0],
        rotationY: 0,
        length: 2,
        width: 0.2,
        height: 0.1,
        topY: 0.1,
      },
      {
        edgeKey: "e-door-1",
        kind: "door-threshold-step",
        axis: "horizontal",
        direction: "north",
        position: [1, 0, 0],
        rotationY: 0,
        length: 1.5,
        width: 0.25,
        height: 0.08,
        topY: 0.08,
      },
      {
        edgeKey: "e-door-2",
        kind: "door-threshold-step",
        axis: "vertical",
        direction: "east",
        position: [3, 0, 0],
        rotationY: Math.PI / 2,
        length: 1.5,
        width: 0.25,
        height: 0.08,
        topY: 0.08,
      },
      {
        edgeKey: "e-bevel",
        kind: "outer-bevel-border",
        axis: "horizontal",
        direction: "south",
        position: [-2, 0, 1],
        rotationY: 0,
        length: 4,
        width: 0.3,
        height: 0.12,
        topY: 0.12,
      },
    ];

    const batches = buildEdgeTransitionBatches(transforms, true);
    const byKey = new Map(batches.map((b) => [b.key, b]));

    // 2 door-threshold-step => 2 thresholdStone:shadow + 2 archPilaster:shadow
    assert.equal(byKey.get("thresholdStone:shadow")?.matrices.length, 2);
    assert.equal(byKey.get("archPilaster:shadow")?.matrices.length, 2);
    // 1 outer-bevel-border => 1 outerBevel:noshadow + 1 wallTrim:noshadow
    assert.equal(byKey.get("outerBevel:noshadow")?.matrices.length, 1);
    assert.equal(byKey.get("wallTrim:noshadow")?.matrices.length, 1);
    assert.equal(batches.length, 4);
  });

  it("buildStaticInstancedMesh gera InstancedMesh estático com count e matrizes preservadas", () => {
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial();
    const matrices = [
      composeStaticMatrix({ position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }),
      composeStaticMatrix({ position: [5, 2, -1], rotation: [0, 0, 0], scale: [2, 2, 2] }),
    ];

    const mesh = buildStaticInstancedMesh({
      name: "test-batch",
      geometry: geom,
      material: mat,
      matrices,
      castShadow: true,
      receiveShadow: false,
    });

    assert.equal(mesh.name, "test-batch");
    assert.equal(mesh.count, 2);
    assert.equal(mesh.castShadow, true);
    assert.equal(mesh.receiveShadow, false);
    assert.equal(mesh.matrixAutoUpdate, false);

    const out = new THREE.Matrix4();
    mesh.getMatrixAt(1, out);
    const pos = new THREE.Vector3();
    out.decompose(pos, new THREE.Quaternion(), new THREE.Vector3());
    assert.ok(Math.abs(pos.x - 5) < 1e-5);
    assert.ok(Math.abs(pos.y - 2) < 1e-5);
    assert.ok(Math.abs(pos.z + 1) < 1e-5);

    mesh.dispose();
    geom.dispose();
    mat.dispose();
  });
});
