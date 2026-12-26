import type * as THREE from "three";
import type { BoardFloorPlan, BoardGridMetrics } from "./contractTypes.ts";
import { EdgeTransitionLayer } from "./EdgeTransitionLayer";
import { FloorDecalLayer } from "./FloorDecalLayer";
import { InteriorWallLayer } from "./InteriorWallLayer";
import { ModularZoneMesh } from "./ModularZoneMesh";
import type { ThreePbrMaterialPool } from "./pbrMaterialPool.ts";
import { RoadNetworkLayer } from "./RoadNetworkLayer";

export interface ModularFloorLayersProps {
  readonly plan: BoardFloorPlan;
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly materialPool: ThreePbrMaterialPool;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly sharedUnitBox: THREE.BoxGeometry;
  readonly receiveShadow: boolean;
  readonly castShadow: boolean;
  readonly deferDecals?: boolean;
}

export function ModularFloorLayers(p: ModularFloorLayersProps) {
  return (
    <>
      <ModularZoneMesh
        zones={p.plan.zones}
        seamlessTransitions={p.plan.transitions}
        boardMetrics={p.boardMetrics}
        gridSize={p.gridSize}
        materialPool={p.materialPool}
        sharedUnitPlane={p.sharedUnitPlane}
        receiveShadow={p.receiveShadow}
      />
      <RoadNetworkLayer
        plan={p.plan}
        boardMetrics={p.boardMetrics}
        gridSize={p.gridSize}
        sharedUnitPlane={p.sharedUnitPlane}
        receiveShadow={p.receiveShadow}
      />
      {p.deferDecals === true ? null : (
        <FloorDecalLayer
          decals={p.plan.decals}
          zones={p.plan.zones}
          boardMetrics={p.boardMetrics}
          gridSize={p.gridSize}
          materialPool={p.materialPool}
          sharedUnitPlane={p.sharedUnitPlane}
          receiveShadow={p.receiveShadow}
        />
      )}
      <EdgeTransitionLayer
        transitions={p.plan.transitions}
        boardMetrics={p.boardMetrics}
        gridSize={p.gridSize}
        sharedUnitBox={p.sharedUnitBox}
        receiveShadow={p.receiveShadow}
        castShadow={p.castShadow}
      />
      <InteriorWallLayer
        transitions={p.plan.transitions}
        boardMetrics={p.boardMetrics}
        gridSize={p.gridSize}
        receiveShadow={p.receiveShadow}
        castShadow={p.castShadow}
      />
    </>
  );
}
