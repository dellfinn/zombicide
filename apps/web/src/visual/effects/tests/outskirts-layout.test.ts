import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { BoardBounds } from "../../board/types.ts";
import {
  OUTSKIRTS_BOARD_FOOTPRINT_GAP,
  OUTSKIRTS_MAX_LIGHTS,
  OUTSKIRTS_MIN_ITEM_GAP,
  OUTSKIRTS_MODEL_BASE_URL,
  OUTSKIRTS_MODEL_FOOTPRINTS,
  OUTSKIRTS_SAFETY_MARGIN,
  OUTSKIRTS_TORCH_COLOR,
  computeBoardClearance,
  computeOutskirtsPlacements,
  extractOutskirtsLights,
  fnv1a32,
  resolveOutskirtsOverlaps,
  validateOutskirtsPlacements,
  type OutskirtsPlacement,
} from "../outskirtsLayout.ts";
import * as THREE from "three";
import {
  OUTSKIRTS_GROUND_Y,
  OUTSKIRTS_MATERIAL_PALETTE,
  applyOutskirtsThemeMaterials,
} from "../outskirtsMaterials.ts";
import { computeVaultChamberExclusionZone } from "../vaultChamberTheme.ts";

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

describe("outskirtsLayout", () => {
  it("is 100% deterministic for the same bounds and seed (FNV-1a, zero Math.random)", () => {
    const bounds = makeBounds(2, 2);
    const runA = computeOutskirtsPlacements(bounds, 4242);
    const runB = computeOutskirtsPlacements(bounds, 4242);

    assert.deepEqual(runA, runB);
    assert.ok(runA.length >= 16, "expected rich outskirts ring around board");
    assert.equal(fnv1a32("vigilia-test", 1337), fnv1a32("vigilia-test", 1337));
  });

  it("produces distinct deterministic layouts for different seeds", () => {
    const bounds = makeBounds(2, 3);
    const runA = computeOutskirtsPlacements(bounds, 1001);
    const runB = computeOutskirtsPlacements(bounds, 9009);

    assert.notDeepEqual(runA, runB);
  });

  it("never invades the board or safety margin (>= 1.35u) across 1x2, 2x2, 2x3 and 3x3 grids", () => {
    const grids: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [2, 2],
      [2, 3],
      [3, 3],
    ];

    for (const [cols, rows] of grids) {
      const bounds = makeBounds(cols, rows);
      const placements = computeOutskirtsPlacements(bounds, 1337);
      assert.ok(placements.length > 0, `expected placements for ${cols}x${rows}`);

      for (const item of placements) {
        const [x, y, z] = item.position;
        assert.equal(y, 0, `expected base at Y=0 for ${item.id}`);
        const clearance = computeBoardClearance(x, z, bounds);
        assert.ok(
          clearance >= OUTSKIRTS_SAFETY_MARGIN,
          `item ${item.id} on ${cols}x${rows} invaded safety margin: clearance=${clearance} < ${OUTSKIRTS_SAFETY_MARGIN}`,
        );
        assert.ok(
          item.modelUrl.startsWith(`${OUTSKIRTS_MODEL_BASE_URL}/outskirts_`) &&
            item.modelUrl.endsWith(".glb"),
          `unexpected modelUrl for ${item.id}: ${item.modelUrl}`,
        );
      }
    }
  });

  it("never overlaps any two outskirts OBBs or invades board bounds across all grids, seeds and shifted centers", () => {
    const grids: ReadonlyArray<readonly [number, number]> = [
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
      [2, 3],
      [3, 2],
      [3, 3],
      [3, 4],
      [4, 3],
    ];
    const seeds = [1337, 0, 42, 777, 1001, 4242, 9009];

    for (const [cols, rows] of grids) {
      for (const seed of seeds) {
        const bounds = makeBounds(
          cols,
          rows,
          5.0,
          seed === 777 ? 12.5 : 0,
          seed === 777 ? -7.5 : 0,
        );
        const placements = computeOutskirtsPlacements(bounds, seed);
        const validation = validateOutskirtsPlacements(placements, bounds, {
          minItemGap: OUTSKIRTS_MIN_ITEM_GAP - 0.02,
          minBoardGap: OUTSKIRTS_BOARD_FOOTPRINT_GAP - 0.02,
        });

        assert.equal(
          validation.overlaps.length,
          0,
          `overlaps on ${cols}x${rows} seed=${seed}: ${JSON.stringify(validation.overlaps)}`,
        );
        assert.equal(
          validation.boardInvasions.length,
          0,
          `board invasions on ${cols}x${rows} seed=${seed}: ${JSON.stringify(validation.boardInvasions)}`,
        );
      }
    }
  });

  it("defines valid positive footprints for every outskirts model referenced by computeOutskirtsPlacements", () => {
    const placements = computeOutskirtsPlacements(makeBounds(2, 2), 1337);
    for (const item of placements) {
      assert.ok(
        Object.hasOwn(OUTSKIRTS_MODEL_FOOTPRINTS, item.modelFile),
        `missing footprint entry for ${item.modelFile}`,
      );
      const fp = OUTSKIRTS_MODEL_FOOTPRINTS[item.modelFile];
      assert.ok(fp.halfX > 0 && fp.halfZ > 0, `invalid footprint for ${item.modelFile}`);
    }
  });

  it("separates artificially colliding placements deterministically via resolveOutskirtsOverlaps", () => {
    const bounds = makeBounds(2, 2);
    const colliding: readonly OutskirtsPlacement[] = [
      {
        id: "house_test",
        modelFile: "outskirts_house_ruin_a.glb",
        modelUrl: `${OUTSKIRTS_MODEL_BASE_URL}/outskirts_house_ruin_a.glb`,
        category: "house",
        position: [bounds.maxX + 4.5, 0, bounds.minZ - 3.5],
        rotationY: 0.2,
        scale: 1.0,
        emitsLight: false,
      },
      {
        id: "wall_test",
        modelFile: "outskirts_wall_broken.glb",
        modelUrl: `${OUTSKIRTS_MODEL_BASE_URL}/outskirts_wall_broken.glb`,
        category: "wall",
        position: [bounds.maxX + 4.2, 0, bounds.minZ - 3.2],
        rotationY: 0.1,
        scale: 1.0,
        emitsLight: false,
      },
      {
        id: "brazier_test",
        modelFile: "outskirts_brazier.glb",
        modelUrl: `${OUTSKIRTS_MODEL_BASE_URL}/outskirts_brazier.glb`,
        category: "light",
        position: [bounds.maxX + 4.2, 0, bounds.minZ - 3.2],
        rotationY: 0,
        scale: 1.0,
        emitsLight: true,
      },
    ];

    assert.equal(validateOutskirtsPlacements(colliding, bounds).ok, false);
    const resolved = resolveOutskirtsOverlaps(colliding, bounds, OUTSKIRTS_SAFETY_MARGIN);
    const check = validateOutskirtsPlacements(resolved, bounds, {
      minItemGap: OUTSKIRTS_MIN_ITEM_GAP - 0.02,
      minBoardGap: OUTSKIRTS_BOARD_FOOTPRINT_GAP - 0.02,
    });
    assert.equal(check.ok, true, JSON.stringify(check));
  });

  it("keeps outskirts props completely clear of off-board VaultChamber3D exclusion zones (including open hatches)", () => {
    const bounds = makeBounds(2, 3);
    const vaultExclusions = [
      computeVaultChamberExclusionZone("vault:yellow", {
        center: [bounds.maxX + 3.5, 0, bounds.center[2] - 2.1],
        width: 3.1,
        depth: 3.1,
      }),
      computeVaultChamberExclusionZone("vault:violet", {
        center: [bounds.maxX + 3.5, 0, bounds.center[2] + 2.1],
        width: 3.1,
        depth: 3.1,
      }),
    ];
    const placements = computeOutskirtsPlacements(bounds, 1337, vaultExclusions);
    const check = validateOutskirtsPlacements(placements, bounds, {
      minItemGap: OUTSKIRTS_MIN_ITEM_GAP - 0.02,
      minBoardGap: OUTSKIRTS_BOARD_FOOTPRINT_GAP - 0.02,
      exclusionZones: vaultExclusions,
    });
    assert.equal(check.ok, true, JSON.stringify(check));
  });

  it("respects shifted non-zero board centers without invading bounds", () => {
    const shiftedBounds = makeBounds(2, 2, 5.0, 12.5, -7.5);
    const placements = computeOutskirtsPlacements(shiftedBounds, 777);

    for (const item of placements) {
      const clearance = computeBoardClearance(item.position[0], item.position[2], shiftedBounds);
      assert.ok(
        clearance >= OUTSKIRTS_SAFETY_MARGIN,
        `shifted item ${item.id} clearance ${clearance} < ${OUTSKIRTS_SAFETY_MARGIN}`,
      );
    }
  });

  it("caps dynamic warm amber torch/brazier lights at <= 4", () => {
    const grids: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [2, 2],
      [2, 3],
      [3, 3],
    ];

    for (const [cols, rows] of grids) {
      const bounds = makeBounds(cols, rows);
      const placements = computeOutskirtsPlacements(bounds);
      const emissivePlacements = placements.filter((p) => p.emitsLight);
      const lights = extractOutskirtsLights(placements);

      assert.ok(
        emissivePlacements.length <= OUTSKIRTS_MAX_LIGHTS,
        `expected <= ${OUTSKIRTS_MAX_LIGHTS} emissive placements, got ${emissivePlacements.length}`,
      );
      assert.ok(
        lights.length > 0 && lights.length <= OUTSKIRTS_MAX_LIGHTS,
        `expected 1..${OUTSKIRTS_MAX_LIGHTS} extracted lights, got ${lights.length}`,
      );

      for (const lt of lights) {
        assert.equal(lt.color, OUTSKIRTS_TORCH_COLOR);
        assert.ok(lt.position[1] > 0, `expected torch light above ground: ${lt.id}`);
      }
    }
  });

  it("populates all expected architectural and prop categories", () => {
    const placements = computeOutskirtsPlacements(makeBounds(2, 2));
    const categories = new Set(placements.map((p) => p.category));
    assert.ok(categories.has("house"));
    assert.ok(categories.has("wall"));
    assert.ok(categories.has("prop"));
    assert.ok(categories.has("light"));
  });

  it("defines all 10 dark medieval themed materials (no white fallback) and aligns models to ground plane", () => {
    assert.equal(OUTSKIRTS_GROUND_Y, -0.165);
    const expected = [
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
    for (const name of expected) {
      assert.ok(
        Object.hasOwn(OUTSKIRTS_MATERIAL_PALETTE, name),
        `missing material theme for ${name}`,
      );
      const theme = OUTSKIRTS_MATERIAL_PALETTE[name];
      assert.notEqual(theme.color.toLowerCase(), "#ffffff");
    }
  });

  it("attaches procedural PBR textures (albedo, normal, roughness) and preserves baked aoMap on outskirts materials", () => {
    const aoTexture = new THREE.DataTexture(new Uint8Array([180, 180, 180, 255]), 1, 1);
    const matWithAo = new THREE.MeshStandardMaterial({
      name: "Mat_Outskirts_StoneDark",
      aoMap: aoTexture,
    });
    const matWithoutAo = new THREE.MeshStandardMaterial({
      name: "Mat_Outskirts_PlasterAged",
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [matWithAo, matWithoutAo]);

    applyOutskirtsThemeMaterials(mesh);

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const stoneMat = materials[0];
    const plasterMat = materials[1];

    assert.equal(stoneMat.aoMap, aoTexture);
    assert.equal(stoneMat.aoMapIntensity, 0.9);
    assert.ok(stoneMat.map instanceof THREE.DataTexture);
    assert.ok(stoneMat.normalMap instanceof THREE.DataTexture);
    assert.ok(stoneMat.roughnessMap instanceof THREE.DataTexture);

    // Garante ausência de dupla conversão de gama (sRGB): a luminância média em bytes
    // da textura de albedo de Mat_Outskirts_PlasterAged (#6f675b -> ~103) deve ficar próxima
    // do sRGB original (e não esmagada para ~15 por dupla curva linear->sRGB).
    assert.equal(plasterMat.aoMap, null);
    assert.ok(plasterMat.map instanceof THREE.DataTexture);
    assert.ok(plasterMat.normalMap instanceof THREE.DataTexture);
    assert.ok(plasterMat.roughnessMap instanceof THREE.DataTexture);
    const rawData: unknown = plasterMat.map.image.data;
    assert.ok(rawData instanceof Uint8Array, "Esperado Uint8Array no DataTexture de albedo");
    let sumR = 0;
    const pixelCount = rawData.length / 4;
    for (let i = 0; i < rawData.length; i += 4) {
      sumR += rawData[i];
    }
    const avgR = sumR / pixelCount;
    assert.ok(
      avgR >= 80 && avgR <= 135,
      `Albedo sRGB de PlasterAged fora da faixa esperada (possível dupla conversão de gama): avgR=${avgR.toFixed(1)}`,
    );

    aoTexture.dispose();
    for (const mat of materials) mat.dispose();
    mesh.geometry.dispose();
  });
});
