import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { attribute, cos, float, mix, positionLocal, sin, uniform, vec3 } from "three/tsl";
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  type BoardTileData,
} from "../board";
import { useReducedMotion } from "./Atmosphere";
import { TILE_ARCHITECTURE, WALL_EDGE_INSET_UV, type ZoneRectUV } from "./tileArchitecture";

interface ZoneShadowEntry {
  readonly zoneId: string;
  readonly tileId: string;
  readonly matrix: THREE.Matrix4;
  readonly cx: number;
  readonly cy: number;
  readonly width: number;
  readonly height: number;
}

export interface RoomShadowsMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly timeUniform: { value: number };
}

interface RoomShadowGpuHandles {
  readonly darknessArray: Float32Array;
  readonly darknessAttr: THREE.InstancedBufferAttribute;
  readonly timeUniform: { value: number };
}

export function createRoomShadowsMaterial(): RoomShadowsMaterialHandles {
  const uTime = uniform(0);
  const aDarkness = attribute("aDarkness", "float");
  const aLocalRect = attribute("aLocalRect", "vec4");

  const floorPos = aLocalRect.xy.add(positionLocal.xy.mul(aLocalRect.zw));
  const q = floorPos.mul(4.0);
  const wisp = sin(q.x.add(uTime.mul(0.25)).add(sin(q.y.mul(1.4).sub(uTime.mul(0.17)))))
    .mul(0.5)
    .add(0.5);
  const cloud = wisp.mul(
    cos(
      q.y
        .mul(2.0)
        .add(sin(q.x.mul(2.4)))
        .add(uTime.mul(0.33)),
    )
      .mul(0.5)
      .add(0.5),
  );
  const cool = mix(vec3(0.004, 0.005, 0.009), vec3(0.02, 0.028, 0.04), cloud.mul(0.72));

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  material.colorNode = cool;
  material.opacityNode = aDarkness.mul(wisp.mul(0.08).add(0.62));
  material.maskNode = aDarkness.greaterThan(float(0.002));

  return { material, timeUniform: uTime };
}

function buildZoneShadowRect(rect: ZoneRectUV, tileSize: number) {
  const inset = WALL_EDGE_INSET_UV;
  const u0 = Math.max(inset, rect.u0);
  const v0 = Math.max(inset, rect.v0);
  const u1 = Math.min(1 - inset, rect.u1);
  const v1 = Math.min(1 - inset, rect.v1);
  const x0 = (u0 - 0.5) * tileSize;
  const x1 = (u1 - 0.5) * tileSize;
  const y0 = (0.5 - v0) * tileSize;
  const y1 = (0.5 - v1) * tileSize;
  return {
    cx: (x0 + x1) * 0.5,
    cy: (y0 + y1) * 0.5,
    width: Math.abs(x1 - x0),
    height: Math.abs(y1 - y0),
  };
}

export function RoomShadows({
  tiles,
  dark,
  darkZones,
  tileSize = DEFAULT_TILE_SIZE,
}: {
  readonly tiles: readonly BoardTileData[];
  readonly dark: Set<string>;
  readonly darkZones?: Set<string>;
  readonly tileSize?: number;
}) {
  const reduced = useReducedMotion();
  const invalidate = useThree((state) => state.invalidate);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const gpuRef = useRef<RoomShadowGpuHandles | null>(null);

  const entries = useMemo<readonly ZoneShadowEntry[]>(() => {
    const grid = computeBoardGridMetrics(tiles, tileSize);
    const list: ZoneShadowEntry[] = [];
    const tileMat = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const euler = new THREE.Euler();

    for (const tile of tiles) {
      if (!Object.hasOwn(TILE_ARCHITECTURE, tile.face) || tile.isPartialReference === true) {
        continue;
      }
      const spec = TILE_ARCHITECTURE[tile.face];
      if (spec.buildingZones.length === 0) continue;
      const resolvedSize = tile.size ?? tile.dimension ?? grid.tileSize;
      const [wx, wy, wz] = tileCoordToWorldCenter(tile.coord, grid);
      euler.set(0, quarterTurnToRadians(tile.orientation), 0);
      quat.setFromEuler(euler);
      pos.set(wx, wy, wz);
      scale.set(1, 1, 1);
      tileMat.compose(pos, quat, scale);

      for (const quadrant of spec.buildingZones) {
        const zoneId = `${tile.id}:${quadrant}`;
        const { cx, cy, width, height } = buildZoneShadowRect(
          spec.zoneRegions[quadrant],
          resolvedSize,
        );
        euler.set(-Math.PI / 2, 0, 0);
        quat.setFromEuler(euler);
        pos.set(cx, 0.012, -cy);
        scale.set(width, height, 1);
        localMat.compose(pos, quat, scale);

        const worldMat = tileMat.clone().multiply(localMat);
        list.push({
          zoneId,
          tileId: tile.id,
          matrix: worldMat,
          cx,
          cy,
          width,
          height,
        });
      }
    }
    return list;
  }, [tiles, tileSize]);

  const resources = useMemo(() => {
    const count = Math.max(1, entries.length);
    const geom = new THREE.PlaneGeometry(1, 1);
    const rectData = new Float32Array(count * 4);
    const darkData = new Float32Array(count);

    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      rectData[i * 4] = e.cx;
      rectData[i * 4 + 1] = e.cy;
      rectData[i * 4 + 2] = e.width;
      rectData[i * 4 + 3] = e.height;
      darkData[i] = 0;
    }

    const rectAttr = new THREE.InstancedBufferAttribute(rectData, 4);
    const dAttr = new THREE.InstancedBufferAttribute(darkData, 1);
    dAttr.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute("aLocalRect", rectAttr);
    geom.setAttribute("aDarkness", dAttr);

    const { material, timeUniform } = createRoomShadowsMaterial();

    return {
      geometry: geom,
      material,
      handles: {
        darknessArray: darkData,
        darknessAttr: dAttr,
        timeUniform,
      } satisfies RoomShadowGpuHandles,
    };
  }, [entries]);

  useEffect(() => {
    gpuRef.current = resources.handles;
    return () => {
      gpuRef.current = null;
      resources.geometry.dispose();
      resources.material.dispose();
    };
  }, [resources]);

  const targetsRef = useRef<Float32Array>(new Float32Array(0));
  const initializedRef = useRef(false);

  useEffect(() => {
    const mesh = meshRef.current;
    const gpu = gpuRef.current;
    if (!mesh || !gpu || entries.length === 0) return;

    for (let i = 0; i < entries.length; i += 1) {
      mesh.setMatrixAt(i, entries[i].matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.count = entries.length;
    mesh.frustumCulled = false;

    const targets = new Float32Array(entries.length);
    let anyVisible = false;
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      const isZoneDark = darkZones ? darkZones.has(e.zoneId) : dark.has(e.tileId);
      const goal = isZoneDark ? 1 : 0;
      targets[i] = goal;
      if (!initializedRef.current || reduced) {
        gpu.darknessArray[i] = goal;
      }
      if (gpu.darknessArray[i] > 0.002 || goal > 0.002) {
        anyVisible = true;
      }
    }
    initializedRef.current = true;
    targetsRef.current = targets;
    gpu.darknessAttr.needsUpdate = true;
    mesh.visible = anyVisible;
    invalidate();
  }, [entries, dark, darkZones, reduced, invalidate]);

  useFrame(({ clock }, dt) => {
    const mesh = meshRef.current;
    const gpu = gpuRef.current;
    if (!mesh || !gpu || entries.length === 0) return;
    const targets = targetsRef.current;
    if (targets.length !== entries.length) return;

    let anyAnimating = false;
    let anyVisible = false;
    let changed = false;
    const clampedDt = Math.min(dt, 0.1);

    for (let i = 0; i < entries.length; i += 1) {
      const goal = targets[i];
      const prev = gpu.darknessArray[i];
      let next = prev;
      if (reduced) {
        next = goal;
      } else if (prev !== goal) {
        next = THREE.MathUtils.damp(prev, goal, 7, clampedDt);
        if (Math.abs(next - goal) < 0.008) {
          next = goal;
        } else {
          anyAnimating = true;
        }
      }
      if (next !== prev) {
        gpu.darknessArray[i] = next;
        changed = true;
      }
      if (next > 0.002) {
        anyVisible = true;
      }
    }

    if (changed) {
      gpu.darknessAttr.needsUpdate = true;
    }
    mesh.visible = anyVisible;
    if (anyVisible) {
      gpu.timeUniform.value = reduced ? 0 : clock.elapsedTime;
    }
    if (anyAnimating) {
      invalidate();
    }
  });

  if (entries.length === 0) return null;

  return (
    <group name="room-shadows">
      <instancedMesh
        ref={meshRef}
        name="room-shadows-instanced"
        args={[resources.geometry, resources.material, entries.length]}
        renderOrder={-2}
        raycast={() => {}}
      />
    </group>
  );
}
