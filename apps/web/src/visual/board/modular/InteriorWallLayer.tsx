import { Component, Suspense, useEffect, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { resolveDracoDecoderPath } from "../../assets/assetLoader";
import { applyOutskirtsThemeMaterials } from "../../effects/outskirtsMaterials";
import type { BoardGridMetrics, EdgeTransitionSpec } from "./contractTypes.ts";
import { computeInteriorWallPlacements, type InteriorWallPlacement } from "./interiorWallLayout.ts";
import { buildStaticInstancedMesh, composeStaticMatrix } from "./modularInstancing.ts";

export interface InteriorWallLayerProps {
  readonly transitions: readonly EdgeTransitionSpec[];
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly seed?: number;
  readonly receiveShadow?: boolean;
  readonly castShadow?: boolean;
}

interface ModelErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ModelErrorBoundaryState {
  readonly hasError: boolean;
}

const NOOP_RAYCAST: THREE.Object3D["raycast"] = () => {};

/**
 * ErrorBoundary isolado por URL de modelo `.glb` (resetado automaticamente via `key={modelUrl}`).
 * Se algum arquivo ainda não existir em disco antes do merge das branches paralelas,
 * faz fallback silencioso sem interromper a renderização dos demais modelos ou da cena.
 */
class InteriorWallModelErrorBoundary extends Component<
  ModelErrorBoundaryProps,
  ModelErrorBoundaryState
> {
  override state: ModelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(): void {
    // Fallback silencioso intencional para resiliência quando um GLB ainda não está presente.
  }

  override render(): ReactNode {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

interface ExtractedWallSubmesh {
  readonly key: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly localMatrix: THREE.Matrix4;
}

function isBufferGeometry(value: unknown): value is THREE.BufferGeometry {
  return value instanceof THREE.BufferGeometry;
}

function isMaterialOrArray(value: unknown): value is THREE.Material | THREE.Material[] {
  return (
    value instanceof THREE.Material ||
    (Array.isArray(value) && value.every((item) => item instanceof THREE.Material))
  );
}

function extractThemedWallSubmeshes(source: THREE.Object3D): {
  readonly submeshes: readonly ExtractedWallSubmesh[];
  readonly clonedMaterials: readonly THREE.Material[];
} {
  const clonedMaterials: THREE.Material[] = [];
  const submeshes: ExtractedWallSubmesh[] = [];
  const tempRoot = source.clone(true);

  tempRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const rawMat: unknown = obj.material;
    if (Array.isArray(rawMat)) {
      const list: THREE.Material[] = [];
      for (const item of rawMat) {
        if (item instanceof THREE.Material) {
          const cloned = item.clone();
          clonedMaterials.push(cloned);
          list.push(cloned);
        }
      }
      obj.material = list;
    } else if (rawMat instanceof THREE.Material) {
      const cloned = rawMat.clone();
      clonedMaterials.push(cloned);
      obj.material = cloned;
    }
  });

  applyOutskirtsThemeMaterials(tempRoot);
  tempRoot.updateMatrixWorld(true);
  const invRoot = tempRoot.matrixWorld.clone().invert();

  let subIndex = 0;
  tempRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geometry: unknown = obj.geometry;
    if (!isBufferGeometry(geometry)) return;
    const localMatrix = invRoot.clone().multiply(obj.matrixWorld);
    const mat: unknown = obj.material;
    if (isMaterialOrArray(mat)) {
      submeshes.push({
        key: `${obj.name || "mesh"}-${subIndex++}`,
        geometry,
        material: mat,
        localMatrix,
      });
    }
  });

  return { submeshes, clonedMaterials };
}

function groupPlacementsByModel(
  placements: readonly InteriorWallPlacement[],
): readonly [string, readonly InteriorWallPlacement[]][] {
  const groups = new Map<string, InteriorWallPlacement[]>();
  for (const placement of placements) {
    let list = groups.get(placement.modelUrl);
    if (!list) {
      list = [];
      groups.set(placement.modelUrl, list);
    }
    list.push(placement);
  }
  return Array.from(groups.entries());
}

interface InteriorWallModelGroupProps {
  readonly modelUrl: string;
  readonly placements: readonly InteriorWallPlacement[];
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}

function InteriorWallModelGroup({
  modelUrl,
  placements,
  castShadow,
  receiveShadow,
}: InteriorWallModelGroupProps) {
  const invalidate = useThree((state) => state.invalidate);
  const gltf = useGLTF(modelUrl, resolveDracoDecoderPath());

  const built = useMemo(() => {
    if (placements.length === 0) {
      return {
        meshes: [] as Array<{ key: string; mesh: THREE.InstancedMesh }>,
        clonedMaterials: [] as THREE.Material[],
      };
    }
    const { submeshes, clonedMaterials } = extractThemedWallSubmeshes(gltf.scene);
    const placementMatrices = placements.map((placement) =>
      composeStaticMatrix({
        position: placement.position,
        rotation: [0, placement.rotationY, 0],
        scale: placement.scale,
      }),
    );

    const meshes = submeshes.map((sub) => {
      const matrices = placementMatrices.map((pMat) => pMat.clone().multiply(sub.localMatrix));
      const instanced = buildStaticInstancedMesh({
        name: `interior-wall-instanced-${sub.key}`,
        geometry: sub.geometry,
        material: sub.material,
        matrices,
        castShadow,
        receiveShadow,
      });
      instanced.raycast = NOOP_RAYCAST;
      return { key: sub.key, mesh: instanced };
    });

    return { meshes, clonedMaterials };
  }, [gltf.scene, placements, castShadow, receiveShadow]);

  useEffect(() => {
    invalidate();
    return () => {
      for (const item of built.meshes) {
        item.mesh.dispose();
      }
      for (const mat of built.clonedMaterials) {
        mat.dispose();
      }
    };
  }, [built, invalidate]);

  return (
    <group name={`interior-wall-group-${modelUrl}`} raycast={NOOP_RAYCAST}>
      {built.meshes.map((item) => (
        <primitive key={item.key} object={item.mesh} />
      ))}
    </group>
  );
}

/**
 * Camada 3D de paredes internas modulares (retas, janelas, portas, arcos e cantos em L)
 * instanciadas por modelo/submesh sobre as transições do tabuleiro modular.
 */
export function InteriorWallLayer({
  transitions,
  boardMetrics,
  gridSize,
  seed = 0,
  receiveShadow = true,
  castShadow = true,
}: InteriorWallLayerProps) {
  const invalidate = useThree((state) => state.invalidate);

  const placements = useMemo(
    () => computeInteriorWallPlacements(transitions, boardMetrics, gridSize, seed),
    [transitions, boardMetrics, gridSize, seed],
  );
  const groupedByModel = useMemo(() => groupPlacementsByModel(placements), [placements]);

  useEffect(() => {
    invalidate();
  });

  if (groupedByModel.length === 0) return null;

  return (
    <group name="modular-floor-layer-interior-walls" raycast={NOOP_RAYCAST}>
      {groupedByModel.map(([modelUrl, modelPlacements]) => (
        <InteriorWallModelErrorBoundary key={modelUrl}>
          <Suspense fallback={null}>
            <InteriorWallModelGroup
              modelUrl={modelUrl}
              placements={modelPlacements}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            />
          </Suspense>
        </InteriorWallModelErrorBoundary>
      ))}
    </group>
  );
}
