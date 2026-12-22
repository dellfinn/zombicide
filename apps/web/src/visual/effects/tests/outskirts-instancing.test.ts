import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { BoardBounds } from "../../board/types.ts";
import {
  computeOutskirtsPlacements,
  extractOutskirtsLights,
  type OutskirtsPlacement,
} from "../outskirtsLayout.ts";
import { OUTSKIRTS_GROUND_Y, applyOutskirtsThemeMaterials } from "../outskirtsMaterials.ts";
import {
  OUTSKIRTS_LIGHT_DECAL_Y_OFFSET,
  OUTSKIRTS_WINDOW_GLOW_COLOR,
  OUTSKIRTS_WINDOW_GLOW_INTENSITY,
  buildOutskirtsInstancedMeshes,
  composePlacementMatrix,
  computeHouseWindowGlows,
  computeOutskirtsLightDecals,
  disposeInstancedMeshes,
  extractTemplateSubmeshes,
  groupPlacementsByModelUrl,
} from "../outskirtsInstancing.ts";

function makeBounds(cols: number, rows: number, tileSize = 5.0): BoardBounds {
  const width = cols * tileSize;
  const depth = rows * tileSize;
  return {
    minX: -width / 2,
    maxX: width / 2,
    minZ: -depth / 2,
    maxZ: depth / 2,
    width,
    depth,
    center: [0, 0, 0],
    cols,
    rows,
    tileSize,
    tileThickness: 0.25,
  };
}

function makeMockTemplate(submeshCount: number): THREE.Group {
  const root = new THREE.Group();
  const childGroup = new THREE.Group();
  childGroup.position.set(0, 0.5, 0);
  root.add(childGroup);

  for (let i = 0; i < submeshCount; i++) {
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_StoneDark" });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = `part_${i}`;
    mesh.position.set(i * 0.4, 0.25, -0.1 * i);
    childGroup.add(mesh);
  }
  root.updateMatrixWorld(true);
  applyOutskirtsThemeMaterials(root);
  return root;
}

describe("outskirtsInstancing", () => {
  it("groups placements deterministically by modelUrl preserving insertion order", () => {
    const placements = computeOutskirtsPlacements(makeBounds(2, 3), 1337);
    const groups = groupPlacementsByModelUrl(placements);

    const uniqueUrls = new Set(placements.map((p) => p.modelUrl));
    assert.equal(groups.length, uniqueUrls.size);
    assert.ok(groups.length < placements.length, "expected multiple placements sharing models");

    const totalGrouped = groups.reduce((acc, g) => acc + g.placements.length, 0);
    assert.equal(totalGrouped, placements.length);

    for (const group of groups) {
      for (const item of group.placements) {
        assert.equal(item.modelUrl, group.modelUrl);
      }
    }
  });

  it("computes exact placement matrix with OUTSKIRTS_GROUND_Y, rotationY and uniform scale", () => {
    const placement: OutskirtsPlacement = {
      id: "house_0",
      modelFile: "outskirts_house_ruin_a.glb",
      modelUrl: "/models/outskirts/outskirts_house_ruin_a.glb",
      category: "house",
      position: [10.5, 0.2, -7.25],
      rotationY: Math.PI / 3,
      scale: 1.15,
      emitsLight: false,
    };

    const matrix = composePlacementMatrix(placement);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(pos, quat, scale);

    assert.ok(Math.abs(pos.x - 10.5) < 1e-6);
    assert.ok(Math.abs(pos.y - (0.2 + OUTSKIRTS_GROUND_Y)) < 1e-6);
    assert.ok(Math.abs(pos.z - -7.25) < 1e-6);
    assert.ok(Math.abs(scale.x - 1.15) < 1e-5);
    assert.ok(Math.abs(scale.y - 1.15) < 1e-5);
    assert.ok(Math.abs(scale.z - 1.15) < 1e-5);

    const expectedQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      Math.PI / 3,
    );
    assert.ok(Math.abs(quat.dot(expectedQuat)) > 0.999999);
  });

  it("reduces N placements of the same model into 1 InstancedMesh per submesh without cloning geometry or material", () => {
    const placements: readonly OutskirtsPlacement[] = [
      {
        id: "p1",
        modelFile: "outskirts_wall_broken.glb",
        modelUrl: "/models/outskirts/outskirts_wall_broken.glb",
        category: "wall",
        position: [8, 0, 2],
        rotationY: 0,
        scale: 1.0,
        emitsLight: false,
      },
      {
        id: "p2",
        modelFile: "outskirts_wall_broken.glb",
        modelUrl: "/models/outskirts/outskirts_wall_broken.glb",
        category: "wall",
        position: [-8, 0, -2],
        rotationY: Math.PI / 2,
        scale: 1.2,
        emitsLight: false,
      },
      {
        id: "p3",
        modelFile: "outskirts_wall_broken.glb",
        modelUrl: "/models/outskirts/outskirts_wall_broken.glb",
        category: "wall",
        position: [0, 0, 10],
        rotationY: Math.PI,
        scale: 0.9,
        emitsLight: false,
      },
    ];

    const template = makeMockTemplate(2);
    const submeshes = extractTemplateSubmeshes(template);
    assert.equal(submeshes.length, 2);

    const groups = groupPlacementsByModelUrl(placements);
    const templatesByUrl = new Map<string, THREE.Object3D | null>([
      ["/models/outskirts/outskirts_wall_broken.glb", template],
    ]);

    const instanced = buildOutskirtsInstancedMeshes(groups, templatesByUrl);
    assert.equal(instanced.length, 2, "expected 1 InstancedMesh per submesh");

    for (let s = 0; s < submeshes.length; s++) {
      const im = instanced[s];
      assert.equal(im.count, 3);
      assert.equal(im.castShadow, true);
      assert.equal(im.receiveShadow, true);
      assert.equal(im.matrixAutoUpdate, false);
      assert.equal(im.geometry, submeshes[s].geometry, "geometry must be shared, not cloned");
      assert.equal(im.material, submeshes[s].material, "material must be shared, not cloned");
      assert.ok(im.boundingSphere !== null && im.boundingSphere.radius > 0);

      // Verify instance 1 matrix equals placementMatrix * submesh.localMatrix
      const actualMat = new THREE.Matrix4();
      im.getMatrixAt(1, actualMat);
      const expectedMat = new THREE.Matrix4().multiplyMatrices(
        composePlacementMatrix(placements[1]),
        submeshes[s].localMatrix,
      );
      for (let k = 0; k < 16; k++) {
        assert.ok(
          Math.abs(actualMat.elements[k] - expectedMat.elements[k]) < 1e-5,
          `matrix mismatch at element ${k}`,
        );
      }
    }

    // Disposing InstancedMeshes must not corrupt template references
    disposeInstancedMeshes(instanced);
    assert.equal(submeshes[0].geometry instanceof THREE.BufferGeometry, true);

    for (const submesh of submeshes) {
      submesh.geometry.dispose();
      if (Array.isArray(submesh.material)) {
        for (const m of submesh.material) m.dispose();
      } else {
        submesh.material.dispose();
      }
    }
  });

  it("computes window glows for all house placements and light decals for all outskirts lights", () => {
    const placements = computeOutskirtsPlacements(makeBounds(2, 3), 1337);
    const glows = computeHouseWindowGlows(placements);
    const houseCount = placements.filter((p) => p.category === "house").length;

    assert.equal(OUTSKIRTS_WINDOW_GLOW_COLOR, "#ff8c3a");
    assert.equal(OUTSKIRTS_WINDOW_GLOW_INTENSITY, 1.75);
    assert.ok(houseCount > 0);
    assert.ok(glows.length >= houseCount, "each house should contribute >= 1 window glow");

    for (const glow of glows) {
      assert.ok(glow.width > 0 && glow.height > 0);
      assert.ok(glow.speedA > 0 && glow.speedB > 0);
    }

    const lights = extractOutskirtsLights(placements);
    const decals = computeOutskirtsLightDecals(lights);
    assert.equal(decals.length, lights.length);
    assert.ok(decals.length > 0);

    for (let i = 0; i < decals.length; i++) {
      const decal = decals[i];
      const light = lights[i];
      assert.equal(decal.position[0], light.position[0]);
      assert.ok(
        Math.abs(decal.position[1] - (OUTSKIRTS_GROUND_Y + OUTSKIRTS_LIGHT_DECAL_Y_OFFSET)) < 1e-6,
      );
      assert.equal(decal.position[2], light.position[2]);
      assert.equal(decal.color, light.color);
      assert.ok(decal.radius > 0 && decal.intensity > 0);
    }
  });
});
