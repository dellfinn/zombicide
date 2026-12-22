import * as THREE from "three";
import type { EdgeTransitionTransform } from "./layoutMath.ts";

export type TransitionMaterialKey =
  | "thresholdStone"
  | "interiorThreshold"
  | "wallTrim"
  | "archPilaster"
  | "stairsStone"
  | "outerBevel";

export interface EdgeTransitionBoxSpec {
  readonly materialKey: TransitionMaterialKey;
  readonly castShadow: boolean;
  readonly matrix: THREE.Matrix4;
}

export interface EdgeTransitionBatch {
  readonly key: string;
  readonly materialKey: TransitionMaterialKey;
  readonly castShadow: boolean;
  readonly matrices: readonly THREE.Matrix4[];
}

export interface StaticInstanceTransform {
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}

export function composeStaticMatrix(transform: StaticInstanceTransform): THREE.Matrix4 {
  const pos = new THREE.Vector3(
    transform.position[0],
    transform.position[1],
    transform.position[2],
  );
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(transform.rotation[0], transform.rotation[1], transform.rotation[2], "XYZ"),
  );
  const scl = new THREE.Vector3(transform.scale[0], transform.scale[1], transform.scale[2]);
  return new THREE.Matrix4().compose(pos, quat, scl);
}

function composeLocalBoxInEdgeGroup(
  item: EdgeTransitionTransform,
  localPos: readonly [number, number, number],
  localScale: readonly [number, number, number],
): THREE.Matrix4 {
  const groupMat = composeStaticMatrix({
    position: [item.position[0], 0, item.position[2]],
    rotation: [0, item.rotationY, 0],
    scale: [1, 1, 1],
  });
  const localMat = composeStaticMatrix({
    position: localPos,
    rotation: [0, 0, 0],
    scale: localScale,
  });
  return groupMat.multiply(localMat);
}

function collectBoxesForTransition(
  item: EdgeTransitionTransform,
  castShadow: boolean,
): readonly EdgeTransitionBoxSpec[] {
  if (item.kind === "seamless-blend" || item.height <= 0) return [];
  const { length, width, height } = item;

  if (item.kind === "door-threshold-step") {
    return [
      {
        materialKey: "thresholdStone",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, (height * 0.52) / 2, 0],
          [length * 0.88, height * 0.52, width],
        ),
      },
      {
        materialKey: "archPilaster",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, height / 2, 0],
          [length * 0.78, height, width * 0.56],
        ),
      },
    ];
  }

  if (item.kind === "interior-door-threshold") {
    return [
      {
        materialKey: "interiorThreshold",
        castShadow: false,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, height / 2, 0],
          [length * 0.82, height, width],
        ),
      },
    ];
  }

  if (item.kind === "interior-arch") {
    const pilasterSpan = Math.min(length * 0.16, width * 1.15);
    const offsetX = length / 2 - pilasterSpan / 2;
    return [
      {
        materialKey: "interiorThreshold",
        castShadow: false,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, (height * 0.45) / 2, 0],
          [length, height * 0.45, width * 0.65],
        ),
      },
      {
        materialKey: "archPilaster",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [-offsetX, height / 2, 0],
          [pilasterSpan, height, width],
        ),
      },
      {
        materialKey: "archPilaster",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [offsetX, height / 2, 0],
          [pilasterSpan, height, width],
        ),
      },
    ];
  }

  if (item.kind === "stairs-module") {
    const stepDepth = width / 3;
    return [
      {
        materialKey: "stairsStone",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, (height * 0.34) / 2, stepDepth],
          [length * 0.86, height * 0.34, stepDepth * 0.96],
        ),
      },
      {
        materialKey: "stairsStone",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, (height * 0.67) / 2, 0],
          [length * 0.86, height * 0.67, stepDepth * 0.96],
        ),
      },
      {
        materialKey: "archPilaster",
        castShadow,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, height / 2, -stepDepth],
          [length * 0.86, height, stepDepth * 0.96],
        ),
      },
    ];
  }

  if (item.kind === "outer-bevel-border") {
    return [
      {
        materialKey: "outerBevel",
        castShadow: false,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, height / 2, 0],
          [length, height, width * 0.62],
        ),
      },
      {
        materialKey: "wallTrim",
        castShadow: false,
        matrix: composeLocalBoxInEdgeGroup(
          item,
          [0, (height * 0.55) / 2, 0],
          [length, height * 0.55, width],
        ),
      },
    ];
  }

  return [
    {
      materialKey: "wallTrim",
      castShadow,
      matrix: composeLocalBoxInEdgeGroup(item, [0, height / 2, 0], [length, height, width]),
    },
  ];
}

export function buildEdgeTransitionBatches(
  transforms: readonly EdgeTransitionTransform[],
  castShadow: boolean,
): readonly EdgeTransitionBatch[] {
  const byKey = new Map<
    string,
    { materialKey: TransitionMaterialKey; castShadow: boolean; matrices: THREE.Matrix4[] }
  >();

  for (const item of transforms) {
    const boxes = collectBoxesForTransition(item, castShadow);
    for (const box of boxes) {
      const key = `${box.materialKey}:${box.castShadow ? "shadow" : "noshadow"}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.matrices.push(box.matrix);
      } else {
        byKey.set(key, {
          materialKey: box.materialKey,
          castShadow: box.castShadow,
          matrices: [box.matrix],
        });
      }
    }
  }

  return [...byKey.entries()].map(([key, bucket]) => ({
    key,
    materialKey: bucket.materialKey,
    castShadow: bucket.castShadow,
    matrices: bucket.matrices,
  }));
}

export function buildStaticInstancedMesh(params: {
  readonly name: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly matrices: readonly THREE.Matrix4[];
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(params.geometry, params.material, params.matrices.length);
  mesh.name = params.name;
  mesh.castShadow = params.castShadow;
  mesh.receiveShadow = params.receiveShadow;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  for (let i = 0; i < params.matrices.length; i++) {
    mesh.setMatrixAt(i, params.matrices[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}
