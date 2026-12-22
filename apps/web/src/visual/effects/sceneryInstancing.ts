import * as THREE from "three";
import { getEnvironmentAsset } from "../assets/assetRegistry.ts";
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
} from "../board/coordinates.ts";
import type { BoardTileData } from "../board/types.ts";
import {
  collectBoardWallsWorld,
  resolvePropPlacementLocal,
  TILE_ARCHITECTURE,
} from "./tileArchitecture.ts";
import type { WorldVec3 } from "./types.ts";

export interface SceneryInstanceTransform {
  readonly key: string;
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly scale: number | WorldVec3;
}

export interface SceneryInstanceGroup {
  readonly previewPath: string;
  readonly transforms: readonly SceneryInstanceTransform[];
}

export interface GroundedStaticSubmesh {
  readonly name: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly localMatrix: THREE.Matrix4;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

function isBufferGeometry(value: unknown): value is THREE.BufferGeometry {
  return value instanceof THREE.BufferGeometry;
}

function resolveMeshMaterial(value: unknown): THREE.Material | THREE.Material[] | null {
  if (value instanceof THREE.Material) return value;
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item): item is THREE.Material => item instanceof THREE.Material)
  ) {
    return value;
  }
  return null;
}

function isHierarchyVisible(node: THREE.Object3D, root: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = node;
  while (current !== null) {
    if (!current.visible) return false;
    if (current === root) break;
    current = current.parent;
  }
  return true;
}

function appendTransform(
  groupsByPath: Map<string, SceneryInstanceTransform[]>,
  previewPath: string,
  transform: SceneryInstanceTransform,
): void {
  let list = groupsByPath.get(previewPath);
  if (!list) {
    list = [];
    groupsByPath.set(previewPath, list);
  }
  list.push(transform);
}

/**
 * Coleta todas as muralhas e props estáticos dos tiles ativos, resolvendo suas
 * transformações em espaço mundial e agrupando por `previewPath` (GLB único).
 */
export function collectSceneryInstanceGroups(
  tiles: readonly BoardTileData[],
  tileSize: number = DEFAULT_TILE_SIZE,
): readonly SceneryInstanceGroup[] {
  const activeTiles = tiles.filter((t) => t.isPartialReference !== true);
  const grid = computeBoardGridMetrics(tiles, tileSize);
  const worldWalls = collectBoardWallsWorld(activeTiles, tileSize);
  const groupsByPath = new Map<string, SceneryInstanceTransform[]>();

  if (worldWalls.length > 0) {
    const wallPreviewPath = getEnvironmentAsset("muralha").path;
    for (const wall of worldWalls) {
      const wallKey = `wall:${wall.tileId}:${wall.start[0].toFixed(3)},${wall.start[2].toFixed(3)}->${wall.end[0].toFixed(3)},${wall.end[2].toFixed(3)}`;
      appendTransform(groupsByPath, wallPreviewPath, {
        key: wallKey,
        position: wall.center,
        rotationY: wall.rotationY,
        scale: wall.scale,
      });
    }
  }

  for (const tile of activeTiles) {
    if (!Object.hasOwn(TILE_ARCHITECTURE, tile.face)) continue;
    const layout = TILE_ARCHITECTURE[tile.face];
    if (layout.props.length === 0) continue;

    const effectiveSize = tile.size ?? tile.dimension ?? grid.tileSize;
    const [tileCenterX, tileCenterY, tileCenterZ] = tileCoordToWorldCenter(tile.coord, grid);
    const tileRotationY = quarterTurnToRadians(tile.orientation);

    for (const prop of layout.props) {
      const resolved = resolvePropPlacementLocal(prop, effectiveSize);
      const [rotX, rotZ] = rotateLocalOffsetXZ(
        resolved.localPosition[0],
        resolved.localPosition[2],
        tile.orientation,
      );
      const worldPosition: WorldVec3 = [
        cleanZero(tileCenterX + rotX),
        cleanZero(tileCenterY + resolved.localPosition[1]),
        cleanZero(tileCenterZ + rotZ),
      ];
      const worldRotationY = cleanZero(tileRotationY + resolved.rotationY);
      const propKey = `prop:${tile.id}:${prop.asset}:${prop.u.toFixed(3)},${prop.v.toFixed(3)}:${prop.rotationY.toFixed(2)}`;
      const previewPath = getEnvironmentAsset(resolved.asset).path;

      appendTransform(groupsByPath, previewPath, {
        key: propKey,
        position: worldPosition,
        rotationY: worldRotationY,
        scale: resolved.scale,
      });
    }
  }

  return Array.from(groupsByPath.entries(), ([previewPath, transforms]) => ({
    previewPath,
    transforms,
  }));
}

/**
 * Extrai todos os `THREE.Mesh` estáticos de uma cena GLTF sem mutar a cena
 * cacheada, aplicando exatamente o mesmo grounding de `wrapGroundedScene`
 * (centro XZ em 0 e base `box.min.y` apoiada em `y = 0`).
 */
export function extractGroundedStaticSubmeshes(
  gltfScene: THREE.Object3D,
): readonly GroundedStaticSubmesh[] {
  gltfScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const groundOffsetMatrix = new THREE.Matrix4();

  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    groundOffsetMatrix.makeTranslation(-center.x, -box.min.y, -center.z);
  }

  const submeshes: GroundedStaticSubmesh[] = [];
  gltfScene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (!isHierarchyVisible(node, gltfScene)) return;
    const rawGeometry: unknown = node.geometry;
    if (!isBufferGeometry(rawGeometry)) return;
    const material = resolveMeshMaterial(node.material);
    if (material === null) return;
    const geometry = rawGeometry;

    const localMatrix = new THREE.Matrix4().multiplyMatrices(groundOffsetMatrix, node.matrixWorld);
    submeshes.push({
      name: node.name,
      geometry,
      material,
      localMatrix,
      castShadow: true,
      receiveShadow: true,
    });
  });

  return submeshes;
}

/**
 * Compõe a matriz de transformação mundial de uma instância (posição, rotação Y
 * e escala escalar ou não-uniforme `[sx, sy, sz]`).
 */
export function composeSceneryInstanceMatrix(
  transform: SceneryInstanceTransform,
  target: THREE.Matrix4 = new THREE.Matrix4(),
  scratchPosition: THREE.Vector3 = new THREE.Vector3(),
  scratchQuaternion: THREE.Quaternion = new THREE.Quaternion(),
  scratchScale: THREE.Vector3 = new THREE.Vector3(),
): THREE.Matrix4 {
  scratchPosition.set(transform.position[0], transform.position[1], transform.position[2]);
  scratchQuaternion.setFromAxisAngle(Y_AXIS, transform.rotationY);
  if (typeof transform.scale === "number") {
    scratchScale.setScalar(transform.scale);
  } else {
    scratchScale.set(transform.scale[0], transform.scale[1], transform.scale[2]);
  }
  return target.compose(scratchPosition, scratchQuaternion, scratchScale);
}

/**
 * Constrói um `THREE.InstancedMesh` por submesh estático para todas as
 * transformações de um grupo, atualizando `boundingBox` e `boundingSphere`
 * para suportar frustum culling sem desaparecimento ao fazer pan/zoom.
 */
export function buildInstancedSceneryMeshes(
  submeshes: readonly GroundedStaticSubmesh[],
  transforms: readonly SceneryInstanceTransform[],
): readonly THREE.InstancedMesh[] {
  if (submeshes.length === 0 || transforms.length === 0) return [];

  const scratchPosition = new THREE.Vector3();
  const scratchQuaternion = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3();
  const scratchInstanceMatrix = new THREE.Matrix4();
  const scratchFinalMatrix = new THREE.Matrix4();

  const meshes: THREE.InstancedMesh[] = [];
  for (const submesh of submeshes) {
    if (submesh.geometry.boundingBox === null) {
      submesh.geometry.computeBoundingBox();
    }
    if (submesh.geometry.boundingSphere === null) {
      submesh.geometry.computeBoundingSphere();
    }

    const instanced = new THREE.InstancedMesh(
      submesh.geometry,
      submesh.material,
      transforms.length,
    );
    instanced.name = submesh.name.length > 0 ? `instanced:${submesh.name}` : "instanced-scenery";
    instanced.castShadow = submesh.castShadow;
    instanced.receiveShadow = submesh.receiveShadow;
    instanced.frustumCulled = true;
    instanced.matrixAutoUpdate = false;
    instanced.updateMatrix();

    for (let i = 0; i < transforms.length; i += 1) {
      composeSceneryInstanceMatrix(
        transforms[i],
        scratchInstanceMatrix,
        scratchPosition,
        scratchQuaternion,
        scratchScale,
      );
      scratchFinalMatrix.multiplyMatrices(scratchInstanceMatrix, submesh.localMatrix);
      instanced.setMatrixAt(i, scratchFinalMatrix);
    }

    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingBox();
    instanced.computeBoundingSphere();
    meshes.push(instanced);
  }

  return meshes;
}
