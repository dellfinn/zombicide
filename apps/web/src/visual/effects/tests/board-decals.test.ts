import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { BoardBounds, ZoneWorldBounds } from "../../board/types.ts";
import {
  BOARD_DECAL_Y_OFFSET,
  MAX_BOARD_DECALS,
  computeBoardDecals,
} from "../boardDecalsLayout.ts";
import {
  OUTSKIRTS_GROUND_Y,
  OUTSKIRTS_MATERIAL_PALETTE,
  applyOutskirtsThemeMaterials,
  getProceduralRoughnessMap,
} from "../outskirtsMaterials.ts";

function makeBounds(
  cols: number,
  rows: number,
  tileSize = 5.0,
  centerX = 0,
  centerZ = 0,
): BoardBounds {
  const width = cols * tileSize;
  const depth = rows * tileSize;
  return {
    minX: centerX - width / 2,
    maxX: centerX + width / 2,
    minZ: centerZ - depth / 2,
    maxZ: centerZ + depth / 2,
    width,
    depth,
    center: [centerX, 0, centerZ],
    cols,
    rows,
    tileSize,
    tileThickness: 0.25,
  };
}

function makeZoneGrid(bounds: BoardBounds, zonesPerTileAxis = 2): Record<string, ZoneWorldBounds> {
  const result: Record<string, ZoneWorldBounds> = {};
  const totalCols = bounds.cols * zonesPerTileAxis;
  const totalRows = bounds.rows * zonesPerTileAxis;
  const zw = bounds.width / totalCols;
  const zd = bounds.depth / totalRows;

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const kindPrefix = (r + c) % 2 === 0 ? "street" : "room";
      const zoneId = `${kindPrefix}_${c}_${r}`;
      const tileId = `tile_${Math.floor(c / zonesPerTileAxis)}_${Math.floor(r / zonesPerTileAxis)}`;
      result[zoneId] = {
        zoneId,
        tileId,
        center: [bounds.minX + (c + 0.5) * zw, 0, bounds.minZ + (r + 0.5) * zd],
        width: zw,
        depth: zd,
      };
    }
  }
  return result;
}

describe("boardDecalsLayout", () => {
  it("is 100% deterministic for identical inputs and varies across seeds", () => {
    const bounds = makeBounds(2, 2);
    const zones = makeZoneGrid(bounds);
    const input = {
      bounds,
      zoneBoundsById: zones,
      spawnZones: ["street_0_0", "street_3_3"],
      beaconZones: ["room_1_2"],
      seed: "mission-0",
    };

    const runA = computeBoardDecals(input);
    const runB = computeBoardDecals(input);
    const runOtherSeed = computeBoardDecals({ ...input, seed: "mission-9" });

    assert.deepEqual(runA, runB);
    assert.ok(runA.length > 0, "expected non-empty decals");
    assert.notDeepEqual(runA, runOtherSeed);
  });

  it("places blood_stain decals on spawnZones and soot_scorch decals on beaconZones", () => {
    const bounds = makeBounds(2, 2);
    const zones = makeZoneGrid(bounds);
    const spawnZones = ["street_0_0", "street_2_2"];
    const beaconZones = ["room_1_0", "room_2_3"];

    const decals = computeBoardDecals({
      bounds,
      zoneBoundsById: zones,
      spawnZones,
      beaconZones,
      seed: 1337,
    });

    for (const spawnId of spawnZones) {
      const bloodInSpawn = decals.filter((d) => d.kind === "blood_stain" && d.zoneId === spawnId);
      assert.ok(
        bloodInSpawn.length > 0,
        `expected at least 1 blood_stain in spawn zone ${spawnId}`,
      );
    }

    for (const beaconId of beaconZones) {
      const sootInBeacon = decals.filter((d) => d.kind === "soot_scorch" && d.zoneId === beaconId);
      assert.ok(
        sootInBeacon.length > 0,
        `expected at least 1 soot_scorch in beacon zone ${beaconId}`,
      );
    }

    const hasMoss = decals.some((d) => d.kind === "moss_patch");
    const hasCrack = decals.some((d) => d.kind === "stone_crack");
    assert.ok(hasMoss, "expected ambient moss_patch decals");
    assert.ok(hasCrack, "expected ambient stone_crack decals");
  });

  it("keeps every decal inside its zone and board bounds and caps total at MAX_BOARD_DECALS", () => {
    const bounds = makeBounds(3, 3);
    const zones = makeZoneGrid(bounds, 3);
    const zoneIds = Object.keys(zones);
    const spawnZones = zoneIds.slice(0, 10);
    const beaconZones = zoneIds.slice(10, 18);

    const decals = computeBoardDecals({
      bounds,
      zoneBoundsById: zones,
      spawnZones,
      beaconZones,
      seed: 4242,
    });

    assert.ok(
      decals.length <= MAX_BOARD_DECALS,
      `expected <= ${MAX_BOARD_DECALS} decals, got ${decals.length}`,
    );

    for (const d of decals) {
      assert.ok(
        Object.hasOwn(zones, d.zoneId),
        `decal ${d.id} references unknown zone ${d.zoneId}`,
      );
      const zone = zones[d.zoneId];
      const [x, y, z] = d.position;
      assert.equal(y, BOARD_DECAL_Y_OFFSET);
      assert.ok(x >= bounds.minX && x <= bounds.maxX, `decal ${d.id} x=${x} outside board`);
      assert.ok(z >= bounds.minZ && z <= bounds.maxZ, `decal ${d.id} z=${z} outside board`);
      assert.ok(
        Math.abs(x - zone.center[0]) <= zone.width * 0.5 + 0.001,
        `decal ${d.id} x outside zone ${zone.zoneId}`,
      );
      assert.ok(
        Math.abs(z - zone.center[2]) <= zone.depth * 0.5 + 0.001,
        `decal ${d.id} z outside zone ${zone.zoneId}`,
      );
    }
  });

  it("returns empty array when zoneBoundsById is empty", () => {
    const decals = computeBoardDecals({
      bounds: makeBounds(1, 1),
      zoneBoundsById: {},
      spawnZones: ["z1"],
      beaconZones: ["z2"],
    });
    assert.deepEqual(decals, []);
  });
});

describe("outskirtsMaterials palette & procedural damp roughnessMap", () => {
  it("preserves all 10 OUTSKIRTS_MATERIAL_PALETTE entries, ground Y, and ember emissive config", () => {
    assert.equal(OUTSKIRTS_GROUND_Y, -0.165);

    const expectedNames = [
      "Mat_Outskirts_StoneDark",
      "Mat_Outskirts_StoneMid",
      "Mat_Outskirts_StoneMoss",
      "Mat_Outskirts_PlasterAged",
      "Mat_Outskirts_WoodDark",
      "Mat_Outskirts_WoodCharred",
      "Mat_Outskirts_RoofSlate",
      "Mat_Outskirts_IronDark",
      "Mat_Outskirts_BarkDead",
      "Mat_Outskirts_Ember",
    ];

    assert.equal(Object.keys(OUTSKIRTS_MATERIAL_PALETTE).length, 10);
    for (const name of expectedNames) {
      assert.ok(Object.hasOwn(OUTSKIRTS_MATERIAL_PALETTE, name), `missing ${name} in palette`);
    }

    const ember = OUTSKIRTS_MATERIAL_PALETTE.Mat_Outskirts_Ember;
    assert.equal(ember.emissiveIntensity, 3.2);
    assert.equal(ember.emissive, "#ff842e");
  });

  it("applies deterministic procedural roughnessMap to stone and roof materials without breaking ember/fog", () => {
    const stoneMapA = getProceduralRoughnessMap("stone");
    const stoneMapB = getProceduralRoughnessMap("stone");
    const roofMap = getProceduralRoughnessMap("roof");

    assert.equal(stoneMapA, stoneMapB, "stone roughnessMap should be cached");
    assert.notEqual(stoneMapA, roofMap, "roof roughnessMap should be distinct from stone");

    const stoneData = stoneMapA.image.data;
    const roofData = roofMap.image.data;
    assert.ok(stoneData instanceof Uint8Array);
    assert.ok(roofData instanceof Uint8Array);
    let stoneMin = 255;
    let stoneMax = 0;
    for (let i = 0; i < stoneData.length; i += 4) {
      if (stoneData[i] < stoneMin) stoneMin = stoneData[i];
      if (stoneData[i] > stoneMax) stoneMax = stoneData[i];
    }
    assert.ok(
      stoneMax - stoneMin >= 60,
      `expected meaningful damp/dry roughness variation on stone, got range ${stoneMin}..${stoneMax}`,
    );

    let roofMin = 255;
    let roofMax = 0;
    for (let i = 0; i < roofData.length; i += 4) {
      if (roofData[i] < roofMin) roofMin = roofData[i];
      if (roofData[i] > roofMax) roofMax = roofData[i];
    }
    assert.ok(
      roofMax - roofMin >= 60,
      `expected meaningful damp/dry roughness variation on roof, got range ${roofMin}..${roofMax}`,
    );

    // Verify applyOutskirtsThemeMaterials wires roughnessMap, ember toneMapped=false, and height-fog key
    const root = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_StoneDark.001" });
    const roofMat = new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_RoofSlate" });
    const woodMat = new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_WoodDark" });
    const emberMat = new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_Ember" });

    const geom = new THREE.BoxGeometry(1, 1, 1);
    root.add(new THREE.Mesh(geom, stoneMat));
    root.add(new THREE.Mesh(geom, roofMat));
    root.add(new THREE.Mesh(geom, woodMat));
    root.add(new THREE.Mesh(geom, emberMat));

    applyOutskirtsThemeMaterials(root);

    assert.equal(stoneMat.roughnessMap, stoneMapA);
    assert.equal(roofMat.roughnessMap, roofMap);
    assert.equal(woodMat.roughnessMap, null);
    assert.equal(emberMat.toneMapped, false);
    assert.equal(emberMat.emissiveIntensity, 3.2);
    assert.equal(stoneMat.customProgramCacheKey(), "outskirts-height-fog-v2");
    assert.equal(roofMat.customProgramCacheKey(), "outskirts-height-fog-v2");

    geom.dispose();
    stoneMat.dispose();
    roofMat.dispose();
    woodMat.dispose();
    emberMat.dispose();
  });
});
