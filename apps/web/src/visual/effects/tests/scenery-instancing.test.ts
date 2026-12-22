import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import {
  SCENARIO_CATALOG,
  TILE_DEFINITIONS,
} from "../../../../../../packages/engine/scenarios/index.ts";
import type { ScenarioNumber } from "../../../../../../packages/engine/scenarios/types.ts";
import { getEnvironmentAsset } from "../../assets/assetRegistry.ts";
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
} from "../../board/coordinates.ts";
import type { BoardTileData, QuarterTurn } from "../../board/types.ts";
import {
  buildInstancedSceneryMeshes,
  collectSceneryInstanceGroups,
  composeSceneryInstanceMatrix,
  extractGroundedStaticSubmeshes,
} from "../sceneryInstancing.ts";
import {
  collectBoardWallsWorld,
  resolvePropPlacementLocal,
  TILE_ARCHITECTURE,
} from "../tileArchitecture.ts";

function buildBoardTilesForScenario(num: ScenarioNumber): BoardTileData[] {
  const spec = SCENARIO_CATALOG.find((s) => s.number === num);
  if (spec === undefined) {
    throw new Error(`Cenário ${num} não encontrado`);
  }
  return spec.board.placements.map((p) => ({
    id: p.tileInstanceId,
    face: TILE_DEFINITIONS[p.tileDefId].face,
    coord: { col: p.col, row: p.row },
    orientation: p.rotation,
    textureRef: null,
  }));
}

function matricesClose(a: THREE.Matrix4, b: THREE.Matrix4, eps = 1e-5): boolean {
  for (let i = 0; i < 16; i += 1) {
    if (Math.abs(a.elements[i] - b.elements[i]) > eps) return false;
  }
  return true;
}

describe("sceneryInstancing — agrupamento, grounding e matrizes de InstancedMesh", () => {
  it("agrupa muralhas e props em múltiplos tiles com rotações 0/90/180/270° preservando totais", () => {
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270];
    const faces = ["1V", "2R", "4V", "8R"] as const;
    const tiles: BoardTileData[] = rotations.map((orientation, index) => ({
      id: `t${index}`,
      face: faces[index],
      coord: { col: index % 2, row: Math.floor(index / 2) },
      orientation,
      textureRef: null,
    }));

    const groups = collectSceneryInstanceGroups(tiles, DEFAULT_TILE_SIZE);
    const expectedWalls = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE);
    const expectedPropCount = tiles.reduce(
      (sum, tile) => sum + (TILE_ARCHITECTURE[tile.face]?.props.length ?? 0),
      0,
    );

    const wallPath = getEnvironmentAsset("muralha").path;
    const wallGroup = groups.find((g) => g.previewPath === wallPath);
    assert.ok(wallGroup !== undefined, "Grupo de muralhas deve existir");
    assert.equal(wallGroup.transforms.length, expectedWalls.length);

    const totalTransforms = groups.reduce((sum, g) => sum + g.transforms.length, 0);
    assert.equal(totalTransforms, expectedWalls.length + expectedPropCount);
    assert.ok(
      groups.length < totalTransforms,
      `Número de grupos (${groups.length}) deve ser muito menor que placements (${totalTransforms})`,
    );
  });

  it("compõe matrizes mundiais exatamente idênticas à hierarquia original de grupos para muralhas e props", () => {
    const tiles: BoardTileData[] = [
      { id: "t0", face: "1V", coord: { col: 0, row: 0 }, orientation: 90, textureRef: null },
      { id: "t1", face: "2R", coord: { col: 1, row: 0 }, orientation: 180, textureRef: null },
      { id: "t2", face: "8R", coord: { col: 0, row: 1 }, orientation: 270, textureRef: null },
    ];
    const grid = computeBoardGridMetrics(tiles, DEFAULT_TILE_SIZE);
    const groups = collectSceneryInstanceGroups(tiles, DEFAULT_TILE_SIZE);

    // Verifica composição de uma muralha com escala não-uniforme [sx, sy, sz]
    const expectedWalls = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE);
    const wallPath = getEnvironmentAsset("muralha").path;
    const wallGroup = groups.find((g) => g.previewPath === wallPath);
    assert.ok(wallGroup !== undefined && expectedWalls.length > 0);

    for (let i = 0; i < expectedWalls.length; i += 1) {
      const wall = expectedWalls[i];
      const transform = wallGroup.transforms[i];
      const expectedGroup = new THREE.Group();
      expectedGroup.position.set(wall.center[0], wall.center[1], wall.center[2]);
      expectedGroup.rotation.set(0, wall.rotationY, 0);
      expectedGroup.scale.set(wall.scale[0], wall.scale[1], wall.scale[2]);
      expectedGroup.updateMatrixWorld(true);

      const composed = composeSceneryInstanceMatrix(transform);
      assert.ok(
        matricesClose(composed, expectedGroup.matrixWorld),
        `Matriz da muralha ${i} divergiu do grupo original`,
      );
    }

    // Verifica composição de todos os props comparando com a hierarquia aninhada original
    const transformByKey = new Map(
      groups.flatMap((g) => g.transforms.map((t) => [t.key, t] as const)),
    );
    for (const tile of tiles) {
      const layout = TILE_ARCHITECTURE[tile.face];
      const tileGroup = new THREE.Group();
      const [tx, ty, tz] = tileCoordToWorldCenter(tile.coord, grid);
      tileGroup.position.set(tx, ty, tz);
      tileGroup.rotation.set(0, quarterTurnToRadians(tile.orientation), 0);

      for (const prop of layout.props) {
        const resolved = resolvePropPlacementLocal(prop, DEFAULT_TILE_SIZE);
        const propOffsetGroup = new THREE.Group();
        propOffsetGroup.position.set(
          resolved.localPosition[0],
          resolved.localPosition[1],
          resolved.localPosition[2],
        );
        const modelWrapper = new THREE.Group();
        modelWrapper.rotation.y = resolved.rotationY;
        modelWrapper.scale.setScalar(resolved.scale);
        propOffsetGroup.add(modelWrapper);
        tileGroup.add(propOffsetGroup);
        tileGroup.updateMatrixWorld(true);

        const propKey = `prop:${tile.id}:${prop.asset}:${prop.u.toFixed(3)},${prop.v.toFixed(3)}:${prop.rotationY.toFixed(2)}`;
        const transform = transformByKey.get(propKey);
        assert.ok(transform !== undefined, `Transformação ausente para ${propKey}`);
        const composed = composeSceneryInstanceMatrix(transform);
        assert.ok(
          matricesClose(composed, modelWrapper.matrixWorld),
          `Matriz do prop ${propKey} divergiu da hierarquia original`,
        );

        tileGroup.remove(propOffsetGroup);
      }
    }
  });

  it("extrai submeshes com grounding exato (minY === 0 e centro XZ em 0) sem mutar a cena original", () => {
    const root = new THREE.Group();
    const childGroup = new THREE.Group();
    childGroup.position.set(2, 1.5, -3);
    childGroup.rotation.y = Math.PI / 4;

    const geomA = new THREE.BoxGeometry(2, 4, 2);
    const matA = new THREE.MeshStandardMaterial({ color: 0x887766 });
    const meshA = new THREE.Mesh(geomA, matA);
    meshA.name = "wall-body";
    meshA.position.set(0, 1, 0);

    const geomB = new THREE.BoxGeometry(1, 1, 1);
    const matB = new THREE.MeshStandardMaterial({ color: 0x444444 });
    const meshB = new THREE.Mesh(geomB, matB);
    meshB.name = "wall-cap";
    meshB.position.set(0.5, 3, -0.5);

    childGroup.add(meshA, meshB);
    root.add(childGroup);

    const originalRootPos = root.position.clone();
    const submeshes = extractGroundedStaticSubmeshes(root);

    assert.equal(submeshes.length, 2);
    assert.ok(root.position.equals(originalRootPos), "Cena GLTF cacheada não deve ser mutada");

    // Calcula o bounding box resultante da união dos submeshes com localMatrix aplicada
    const groundedBox = new THREE.Box3();
    for (const sub of submeshes) {
      assert.equal(sub.castShadow, true);
      assert.equal(sub.receiveShadow, true);
      sub.geometry.computeBoundingBox();
      const subBox = sub.geometry.boundingBox!.clone().applyMatrix4(sub.localMatrix);
      groundedBox.union(subBox);
    }

    const groundedCenter = new THREE.Vector3();
    groundedBox.getCenter(groundedCenter);
    assert.ok(Math.abs(groundedBox.min.y) < 1e-5, `minY esperado 0, obtido ${groundedBox.min.y}`);
    assert.ok(Math.abs(groundedCenter.x) < 1e-5, `centro X esperado 0, obtido ${groundedCenter.x}`);
    assert.ok(Math.abs(groundedCenter.z) < 1e-5, `centro Z esperado 0, obtido ${groundedCenter.z}`);

    geomA.dispose();
    geomB.dispose();
    matA.dispose();
    matB.dispose();
  });

  it("reduz drasticamente o número de InstancedMesh frente aos placements individuais na Missão 4 e calcula bounding volumes", () => {
    const mission4Tiles = buildBoardTilesForScenario(4);
    const groups = collectSceneryInstanceGroups(mission4Tiles, DEFAULT_TILE_SIZE);
    const totalPlacements = groups.reduce((sum, g) => sum + g.transforms.length, 0);

    const unitGeom = new THREE.BoxGeometry(1, 2, 0.5);
    const unitMat = new THREE.MeshStandardMaterial();
    const templateScene = new THREE.Group();
    const templateMesh = new THREE.Mesh(unitGeom, unitMat);
    templateMesh.position.set(0, 1, 0);
    templateScene.add(templateMesh);

    const submeshes = extractGroundedStaticSubmeshes(templateScene);
    const allInstanced: THREE.InstancedMesh[] = [];
    for (const group of groups) {
      allInstanced.push(...buildInstancedSceneryMeshes(submeshes, group.transforms));
    }

    assert.ok(totalPlacements > 40, `Missão 4 deve ter dezenas de placements (${totalPlacements})`);
    assert.equal(allInstanced.length, groups.length);
    assert.ok(
      allInstanced.length * 5 < totalPlacements,
      `Contagem de InstancedMesh (${allInstanced.length}) deve ser muito menor que placements (${totalPlacements})`,
    );

    for (const mesh of allInstanced) {
      assert.equal(mesh.frustumCulled, true);
      assert.equal(mesh.matrixAutoUpdate, false);
      assert.equal(mesh.castShadow, true);
      assert.equal(mesh.receiveShadow, true);
      assert.ok(mesh.boundingBox !== null && !mesh.boundingBox.isEmpty());
      assert.ok(mesh.boundingSphere !== null && mesh.boundingSphere.radius > 0);
      mesh.dispose();
    }

    unitGeom.dispose();
    unitMat.dispose();
  });
});
