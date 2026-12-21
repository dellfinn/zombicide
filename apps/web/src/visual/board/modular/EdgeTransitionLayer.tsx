import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { BoardGridMetrics, EdgeTransitionSpec } from "./contractTypes.ts";
import { computeEdgeTransitionTransform, type EdgeTransitionTransform } from "./layoutMath.ts";

export interface EdgeTransitionLayerProps {
  readonly transitions: readonly EdgeTransitionSpec[];
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly sharedUnitBox: THREE.BoxGeometry;
  readonly receiveShadow?: boolean;
  readonly castShadow?: boolean;
}

interface TransitionMaterials {
  readonly thresholdStone: THREE.MeshStandardMaterial;
  readonly interiorThreshold: THREE.MeshStandardMaterial;
  readonly wallTrim: THREE.MeshStandardMaterial;
  readonly archPilaster: THREE.MeshStandardMaterial;
  readonly stairsStone: THREE.MeshStandardMaterial;
  readonly outerBevel: THREE.MeshStandardMaterial;
}

interface TransitionRenderProps {
  readonly item: EdgeTransitionTransform;
  readonly sharedUnitBox: THREE.BoxGeometry;
  readonly materials: TransitionMaterials;
  readonly receiveShadow: boolean;
  readonly castShadow: boolean;
}

function DoorThresholdStep({
  item,
  sharedUnitBox,
  materials,
  receiveShadow,
  castShadow,
}: TransitionRenderProps) {
  const { edgeKey, position, rotationY, length, width, height } = item;
  return (
    <group
      name={`transition-${edgeKey}`}
      position={[position[0], 0, position[2]]}
      rotation={[0, rotationY, 0]}
    >
      <mesh
        geometry={sharedUnitBox}
        material={materials.thresholdStone}
        position={[0, (height * 0.52) / 2, 0]}
        scale={[length * 0.88, height * 0.52, width]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.archPilaster}
        position={[0, height / 2, 0]}
        scale={[length * 0.78, height, width * 0.56]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
    </group>
  );
}

function InteriorArchTransition({
  item,
  sharedUnitBox,
  materials,
  receiveShadow,
  castShadow,
}: TransitionRenderProps) {
  const { edgeKey, position, rotationY, length, width, height } = item;
  const pilasterSpan = Math.min(length * 0.16, width * 1.15);
  const offsetX = length / 2 - pilasterSpan / 2;
  return (
    <group
      name={`transition-${edgeKey}`}
      position={[position[0], 0, position[2]]}
      rotation={[0, rotationY, 0]}
    >
      <mesh
        geometry={sharedUnitBox}
        material={materials.interiorThreshold}
        position={[0, (height * 0.45) / 2, 0]}
        scale={[length, height * 0.45, width * 0.65]}
        receiveShadow={receiveShadow}
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.archPilaster}
        position={[-offsetX, height / 2, 0]}
        scale={[pilasterSpan, height, width]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.archPilaster}
        position={[offsetX, height / 2, 0]}
        scale={[pilasterSpan, height, width]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
    </group>
  );
}

function StairsModuleTransition({
  item,
  sharedUnitBox,
  materials,
  receiveShadow,
  castShadow,
}: TransitionRenderProps) {
  const { edgeKey, position, rotationY, length, width, height } = item;
  const stepDepth = width / 3;
  return (
    <group
      name={`transition-${edgeKey}`}
      position={[position[0], 0, position[2]]}
      rotation={[0, rotationY, 0]}
    >
      <mesh
        geometry={sharedUnitBox}
        material={materials.stairsStone}
        position={[0, (height * 0.34) / 2, stepDepth]}
        scale={[length * 0.86, height * 0.34, stepDepth * 0.96]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.stairsStone}
        position={[0, (height * 0.67) / 2, 0]}
        scale={[length * 0.86, height * 0.67, stepDepth * 0.96]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.archPilaster}
        position={[0, height / 2, -stepDepth]}
        scale={[length * 0.86, height, stepDepth * 0.96]}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
    </group>
  );
}

function OuterBevelTransition({
  item,
  sharedUnitBox,
  materials,
  receiveShadow,
}: TransitionRenderProps) {
  const { edgeKey, position, rotationY, length, width, height } = item;
  return (
    <group
      name={`transition-${edgeKey}`}
      position={[position[0], 0, position[2]]}
      rotation={[0, rotationY, 0]}
    >
      <mesh
        geometry={sharedUnitBox}
        material={materials.outerBevel}
        position={[0, height / 2, 0]}
        scale={[length, height, width * 0.62]}
        receiveShadow={receiveShadow}
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.wallTrim}
        position={[0, (height * 0.55) / 2, 0]}
        scale={[length, height * 0.55, width]}
        receiveShadow={receiveShadow}
      />
    </group>
  );
}

function TransitionItem(props: TransitionRenderProps) {
  const { item, sharedUnitBox, materials, receiveShadow, castShadow } = props;
  if (item.kind === "seamless-blend" || item.height <= 0) return null;
  if (item.kind === "door-threshold-step") return <DoorThresholdStep {...props} />;
  if (item.kind === "interior-door-threshold") {
    return (
      <mesh
        name={`transition-${item.edgeKey}`}
        geometry={sharedUnitBox}
        material={materials.interiorThreshold}
        position={[item.position[0], item.height / 2, item.position[2]]}
        rotation={[0, item.rotationY, 0]}
        scale={[item.length * 0.82, item.height, item.width]}
        receiveShadow={receiveShadow}
      />
    );
  }
  if (item.kind === "interior-arch") return <InteriorArchTransition {...props} />;
  if (item.kind === "stairs-module") return <StairsModuleTransition {...props} />;
  if (item.kind === "outer-bevel-border") return <OuterBevelTransition {...props} />;
  return (
    <mesh
      name={`transition-${item.edgeKey}`}
      geometry={sharedUnitBox}
      material={materials.wallTrim}
      position={[item.position[0], item.height / 2, item.position[2]]}
      rotation={[0, item.rotationY, 0]}
      scale={[item.length, item.height, item.width]}
      receiveShadow={receiveShadow}
      castShadow={castShadow}
    />
  );
}

function useTransitionMaterials(): TransitionMaterials {
  const materials = useMemo<TransitionMaterials>(
    () => ({
      thresholdStone: new THREE.MeshStandardMaterial({
        color: "#635c52",
        roughness: 0.84,
        metalness: 0.06,
      }),
      interiorThreshold: new THREE.MeshStandardMaterial({
        color: "#574a3c",
        roughness: 0.82,
        metalness: 0.05,
      }),
      wallTrim: new THREE.MeshStandardMaterial({
        color: "#342e28",
        roughness: 0.9,
        metalness: 0.06,
      }),
      archPilaster: new THREE.MeshStandardMaterial({
        color: "#6e675d",
        roughness: 0.8,
        metalness: 0.08,
      }),
      stairsStone: new THREE.MeshStandardMaterial({
        color: "#585a60",
        roughness: 0.82,
        metalness: 0.08,
      }),
      outerBevel: new THREE.MeshStandardMaterial({
        color: "#28221d",
        roughness: 0.88,
        metalness: 0.1,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      materials.thresholdStone.dispose();
      materials.interiorThreshold.dispose();
      materials.wallTrim.dispose();
      materials.archPilaster.dispose();
      materials.stairsStone.dispose();
      materials.outerBevel.dispose();
    },
    [materials],
  );
  return materials;
}

export function EdgeTransitionLayer({
  transitions,
  boardMetrics,
  gridSize,
  sharedUnitBox,
  receiveShadow = true,
  castShadow = true,
}: EdgeTransitionLayerProps) {
  const materials = useTransitionMaterials();
  const transforms = useMemo(
    () =>
      transitions
        .filter((t) => t.kind !== "seamless-blend")
        .map((transition) => computeEdgeTransitionTransform(transition, boardMetrics, gridSize)),
    [transitions, boardMetrics, gridSize],
  );
  if (transforms.length === 0) return null;

  return (
    <group name="modular-floor-layer-3-transitions">
      {transforms.map((item) => (
        <TransitionItem
          key={item.edgeKey}
          item={item}
          sharedUnitBox={sharedUnitBox}
          materials={materials}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
      ))}
    </group>
  );
}
