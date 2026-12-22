import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  cloneSkinnedGltfScene,
  getDoorPieceAsset,
  loadGltfAsset,
  resolveAssetUrl,
} from "../assets";
import { Html } from "../HtmlOverlay";
import { DOOR_LEAF_OPEN_RAD, DoorMarker3D } from "./DoorMarker3D";
import { computeEdgeMidpoint } from "./positioning";
import { useEffectsResourcePool } from "./resources";
import { getDoorVisualState, type DoorVisualState } from "./stateMapping";
import {
  DEFAULT_TILE_SIZE,
  TABLETOP_SURFACE_Y,
  getArchitecturalScale,
  getTileScaleRatio,
  type DoorState,
  type EdgeMidpointResult,
  type OpenDoorIntent,
  type ZoneWorldBounds,
} from "./types";

export interface DoorInstancedItem {
  readonly doorId: string;
  readonly state: DoorState;
  readonly color?: "neutral" | "blue" | "green";
  readonly fromZone: ZoneWorldBounds;
  readonly toZone: ZoneWorldBounds;
  readonly placementOverride?: EdgeMidpointResult;
  readonly interactive?: boolean;
  readonly highlighted?: boolean;
  readonly showSymbolBadge?: boolean;
  readonly scale?: number;
}

export interface DoorInstancedLayerProps {
  readonly doors: readonly DoorInstancedItem[];
  readonly tileSize?: number;
  readonly onOpenDoorIntent?: (intent: OpenDoorIntent) => void;
}

interface ResolvedDoorItem {
  readonly item: DoorInstancedItem;
  readonly placement: EdgeMidpointResult;
  readonly worldMatrix: THREE.Matrix4;
  readonly visual: DoorVisualState;
  readonly isClickable: boolean;
  readonly assetPath: string;
  readonly assetScale: number;
  readonly assetYOffset: number;
}

interface StaticSubmeshSpec {
  readonly key: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly localMatrix: THREE.Matrix4;
}

interface LeafSubmeshSpec {
  readonly key: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly subRelativeToFolha: THREE.Matrix4;
}

interface DoorAssetTemplate {
  readonly staticSubmeshes: readonly StaticSubmeshSpec[];
  readonly leafSubmeshes: readonly LeafSubmeshSpec[];
  readonly folhaParentWorld: THREE.Matrix4;
  readonly folhaLocalPos: THREE.Vector3;
  readonly folhaLocalRotX: number;
  readonly folhaLocalRotZ: number;
  readonly folhaLocalScale: THREE.Vector3;
}

const NOOP_RAYCAST: THREE.Object3D["raycast"] = () => {};

function uploadInstanceMatrix(mesh: THREE.InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
}

function isDescendantOf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = node;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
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

function buildDoorAssetTemplate(
  cloned: THREE.Object3D,
  scale: number,
  yOffset: number,
): DoorAssetTemplate {
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;
  }

  const wrapper = new THREE.Group();
  wrapper.scale.setScalar(scale);
  wrapper.position.y = yOffset;
  wrapper.add(cloned);

  const folha = cloned.getObjectByName("Folha") ?? null;
  if (folha) {
    folha.rotation.y = 0;
  }
  wrapper.updateMatrixWorld(true);

  const folhaParentWorld = folha?.parent ? folha.parent.matrixWorld.clone() : new THREE.Matrix4();
  const folhaRestWorldInv = folha ? folha.matrixWorld.clone().invert() : new THREE.Matrix4();
  const folhaLocalPos = folha ? folha.position.clone() : new THREE.Vector3();
  const folhaLocalRotX = folha ? folha.rotation.x : 0;
  const folhaLocalRotZ = folha ? folha.rotation.z : 0;
  const folhaLocalScale = folha ? folha.scale.clone() : new THREE.Vector3(1, 1, 1);

  const staticSubmeshes: StaticSubmeshSpec[] = [];
  const leafSubmeshes: LeafSubmeshSpec[] = [];
  let idx = 0;

  wrapper.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geometry: unknown = obj.geometry;
    if (!isBufferGeometry(geometry)) return;
    const mat: unknown = obj.material;
    if (!isMaterialOrArray(mat)) return;

    const key = `${obj.name || "mesh"}-${idx}`;
    idx += 1;

    if (folha && isDescendantOf(obj, folha)) {
      leafSubmeshes.push({
        key,
        geometry,
        material: mat,
        subRelativeToFolha: folhaRestWorldInv.clone().multiply(obj.matrixWorld),
      });
    } else {
      staticSubmeshes.push({
        key,
        geometry,
        material: mat,
        localMatrix: obj.matrixWorld.clone(),
      });
    }
  });

  return {
    staticSubmeshes,
    leafSubmeshes,
    folhaParentWorld,
    folhaLocalPos,
    folhaLocalRotX,
    folhaLocalRotZ,
    folhaLocalScale,
  };
}

function DoorSymbolBadge({ visual }: { readonly visual: DoorVisualState }) {
  return (
    <Html position={[0, 0.86, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        aria-label={visual.label}
        style={{
          padding: "2px 6px",
          borderRadius: "4px",
          background: "rgba(20, 15, 12, 0.88)",
          border: `1px solid ${visual.accentColor}`,
          color: "#f5ead6",
          fontSize: "11px",
          fontWeight: 700,
          letterSpacing: "0.03em",
          whiteSpace: "nowrap",
        }}
      >
        {visual.symbolGlyph} {visual.label}
      </div>
    </Html>
  );
}

interface DoorAssetGroupProps {
  readonly assetPath: string;
  readonly assetScale: number;
  readonly assetYOffset: number;
  readonly doors: readonly ResolvedDoorItem[];
  readonly tileSize: number;
  readonly onOpenDoorIntent?: (intent: OpenDoorIntent) => void;
}

function DoorAssetInstancedGroup({
  assetPath,
  assetScale,
  assetYOffset,
  doors,
  tileSize,
  onOpenDoorIntent,
}: DoorAssetGroupProps) {
  const invalidate = useThree((state) => state.invalidate);
  const [template, setTemplate] = useState<DoorAssetTemplate | null | "failed">(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const gltf = await loadGltfAsset(resolveAssetUrl(assetPath));
        if (cancelled) return;
        const cloned = cloneSkinnedGltfScene(gltf);
        setTemplate(buildDoorAssetTemplate(cloned, assetScale, assetYOffset));
        invalidate();
      } catch {
        if (cancelled) return;
        setTemplate("failed");
        invalidate();
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [assetPath, assetScale, assetYOffset, invalidate]);

  const currentRadsRef = useRef<Map<string, number>>(new Map());
  const scratchEulerRef = useRef(new THREE.Euler());
  const scratchQuatRef = useRef(new THREE.Quaternion());
  const scratchFolhaLocalRef = useRef(new THREE.Matrix4());
  const scratchFolhaWorldRef = useRef(new THREE.Matrix4());
  const scratchInstanceRef = useRef(new THREE.Matrix4());

  const doorCount = doors.length;
  const built = useMemo(() => {
    if (template === null || template === "failed" || doorCount === 0) {
      return null;
    }

    const staticMeshes = template.staticSubmeshes.map((sub) => {
      const mesh = new THREE.InstancedMesh(sub.geometry, sub.material, doorCount);
      mesh.name = `door-static-instanced-${sub.key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.raycast = NOOP_RAYCAST;
      return { key: sub.key, sub, mesh };
    });

    const leafMeshes = template.leafSubmeshes.map((sub) => {
      const mesh = new THREE.InstancedMesh(sub.geometry, sub.material, doorCount);
      mesh.name = `door-leaf-instanced-${sub.key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.raycast = NOOP_RAYCAST;
      return { key: sub.key, sub, mesh };
    });

    return { staticMeshes, leafMeshes };
  }, [template, doorCount]);

  const builtRef = useRef<typeof built>(null);

  useEffect(() => {
    builtRef.current = built;
    return () => {
      builtRef.current = null;
      if (!built) return;
      for (const item of built.staticMeshes) item.mesh.dispose();
      for (const item of built.leafMeshes) item.mesh.dispose();
    };
  }, [built]);

  // Update static frame matrices in place without recreating InstancedMesh pipelines
  useEffect(() => {
    if (!built || template === null || template === "failed") return;
    const mat = scratchInstanceRef.current;
    for (const staticItem of built.staticMeshes) {
      for (let i = 0; i < doors.length; i += 1) {
        mat.copy(doors[i].worldMatrix).multiply(staticItem.sub.localMatrix);
        staticItem.mesh.setMatrixAt(i, mat);
      }
      uploadInstanceMatrix(staticItem.mesh);
    }
  }, [built, template, doors]);

  // Initialize or update leaf matrices immediately when doors or template change
  useEffect(() => {
    const activeBuilt = builtRef.current;
    if (!activeBuilt || template === null || template === "failed") return;
    const rads = currentRadsRef.current;
    const euler = scratchEulerRef.current;
    const quat = scratchQuatRef.current;
    const folhaLocal = scratchFolhaLocalRef.current;
    const folhaWorld = scratchFolhaWorldRef.current;
    const inst = scratchInstanceRef.current;

    for (let i = 0; i < doors.length; i += 1) {
      const door = doors[i];
      const targetRad = door.item.state === "open" ? DOOR_LEAF_OPEN_RAD : 0;
      const currentRad = rads.get(door.item.doorId) ?? targetRad;
      rads.set(door.item.doorId, currentRad);

      euler.set(template.folhaLocalRotX, currentRad, template.folhaLocalRotZ);
      quat.setFromEuler(euler);
      folhaLocal.compose(template.folhaLocalPos, quat, template.folhaLocalScale);
      folhaWorld.copy(template.folhaParentWorld).multiply(folhaLocal);

      for (const leaf of activeBuilt.leafMeshes) {
        inst.copy(door.worldMatrix).multiply(folhaWorld).multiply(leaf.sub.subRelativeToFolha);
        leaf.mesh.setMatrixAt(i, inst);
      }
    }

    for (const leaf of activeBuilt.leafMeshes) {
      uploadInstanceMatrix(leaf.mesh);
    }
    invalidate();
  }, [template, doors, invalidate]);

  useFrame((_, delta) => {
    const activeBuilt = builtRef.current;
    if (!activeBuilt || template === null || template === "failed") return;
    const rads = currentRadsRef.current;
    const step = Math.min(1, Math.min(delta, 0.05) * 9);
    const euler = scratchEulerRef.current;
    const quat = scratchQuatRef.current;
    const folhaLocal = scratchFolhaLocalRef.current;
    const folhaWorld = scratchFolhaWorldRef.current;
    const inst = scratchInstanceRef.current;

    let anyUpdated = false;
    let anyAnimating = false;

    for (let i = 0; i < doors.length; i += 1) {
      const door = doors[i];
      const targetRad = door.item.state === "open" ? DOOR_LEAF_OPEN_RAD : 0;
      const prevRad = rads.get(door.item.doorId) ?? targetRad;
      const diff = targetRad - prevRad;
      if (Math.abs(diff) < 0.004) {
        if (prevRad === targetRad) continue;
        rads.set(door.item.doorId, targetRad);
      } else {
        rads.set(door.item.doorId, prevRad + diff * step);
        anyAnimating = true;
      }

      const nextRad = rads.get(door.item.doorId) ?? targetRad;
      euler.set(template.folhaLocalRotX, nextRad, template.folhaLocalRotZ);
      quat.setFromEuler(euler);
      folhaLocal.compose(template.folhaLocalPos, quat, template.folhaLocalScale);
      folhaWorld.copy(template.folhaParentWorld).multiply(folhaLocal);

      for (const leaf of activeBuilt.leafMeshes) {
        inst.copy(door.worldMatrix).multiply(folhaWorld).multiply(leaf.sub.subRelativeToFolha);
        leaf.mesh.setMatrixAt(i, inst);
      }
      anyUpdated = true;
    }

    if (anyUpdated) {
      for (const leaf of activeBuilt.leafMeshes) {
        uploadInstanceMatrix(leaf.mesh);
      }
    }
    if (anyAnimating) {
      invalidate();
    }
  });

  if (template === "failed") {
    return (
      <>
        {doors.map((d) => (
          <DoorMarker3D
            key={d.item.doorId}
            doorId={d.item.doorId}
            state={d.item.state}
            color={d.item.color}
            fromZone={d.item.fromZone}
            toZone={d.item.toZone}
            placementOverride={d.item.placementOverride}
            tileSize={tileSize}
            interactive={d.item.interactive}
            highlighted={d.item.highlighted}
            showSymbolBadge={d.item.showSymbolBadge}
            scale={d.item.scale}
            onOpenDoorIntent={onOpenDoorIntent}
          />
        ))}
      </>
    );
  }

  if (!built) return null;

  return (
    <group name={`door-instanced-group-${assetPath}`}>
      {built.staticMeshes.map((item) => (
        <primitive key={item.key} object={item.mesh} />
      ))}
      {built.leafMeshes.map((item) => (
        <primitive key={item.key} object={item.mesh} />
      ))}
    </group>
  );
}

function DoorHitboxOverlay({
  door,
  tileSize,
  onOpenDoorIntent,
}: {
  readonly door: ResolvedDoorItem;
  readonly tileSize: number;
  readonly onOpenDoorIntent?: (intent: OpenDoorIntent) => void;
}) {
  const pool = useEffectsResourcePool();
  const [hovered, setHovered] = useState(false);
  const scale = door.item.scale ?? 1;

  if (!door.isClickable && door.item.showSymbolBadge !== true) {
    return null;
  }

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta >= 5 || !door.isClickable || !onOpenDoorIntent) return;
    onOpenDoorIntent({
      type: "OPEN_DOOR_INTENT",
      doorId: door.item.doorId,
      zones: [door.item.fromZone.zoneId, door.item.toZone.zoneId],
      currentState: door.item.state,
    });
  };

  return (
    <group
      name={`door-hitbox-${door.item.doorId}`}
      position={door.placement.position}
      rotation={[0, door.placement.rotationY, 0]}
      scale={[
        scale * getTileScaleRatio(tileSize),
        scale * getArchitecturalScale(tileSize),
        scale * getArchitecturalScale(tileSize),
      ]}
    >
      {door.isClickable ? (
        <mesh
          geometry={pool.geometries.doorHitbox}
          material={pool.hitboxMaterial}
          position={[0, 0.36, 0]}
          onClick={handleClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            if (hovered) setHovered(false);
          }}
        />
      ) : null}
      {(door.item.showSymbolBadge === true || hovered) && <DoorSymbolBadge visual={door.visual} />}
    </group>
  );
}

export function DoorInstancedLayer({
  doors,
  tileSize = DEFAULT_TILE_SIZE,
  onOpenDoorIntent,
}: DoorInstancedLayerProps) {
  const resolved = useMemo<readonly ResolvedDoorItem[]>(() => {
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scl = new THREE.Vector3();
    const tileRatio = getTileScaleRatio(tileSize);
    const archScale = getArchitecturalScale(tileSize);

    return doors.map((item) => {
      const placement =
        item.placementOverride ??
        computeEdgeMidpoint(item.fromZone, item.toZone, TABLETOP_SURFACE_Y);
      const scale = item.scale ?? 1;
      pos.set(placement.position[0], placement.position[1], placement.position[2]);
      euler.set(0, placement.rotationY, 0);
      quat.setFromEuler(euler);
      scl.set(scale * tileRatio, scale * archScale, scale * archScale);
      const worldMatrix = new THREE.Matrix4().compose(pos, quat, scl);
      const visual = getDoorVisualState(item.state);
      const isClickable =
        (item.interactive ?? true) && visual.canRequestOpen && Boolean(onOpenDoorIntent);
      const asset = getDoorPieceAsset(item.color ?? "neutral", false);
      return {
        item,
        placement,
        worldMatrix,
        visual,
        isClickable,
        assetPath: asset.path,
        assetScale: asset.scale,
        assetYOffset: asset.yOffset,
      };
    });
  }, [doors, tileSize, onOpenDoorIntent]);

  const groupedByAsset = useMemo(() => {
    const map = new Map<
      string,
      { assetScale: number; assetYOffset: number; items: ResolvedDoorItem[] }
    >();
    for (const d of resolved) {
      const existing = map.get(d.assetPath);
      if (existing) {
        existing.items.push(d);
      } else {
        map.set(d.assetPath, {
          assetScale: d.assetScale,
          assetYOffset: d.assetYOffset,
          items: [d],
        });
      }
    }
    return [...map.entries()];
  }, [resolved]);

  if (resolved.length === 0) return null;

  return (
    <group name="doors-instanced-layer">
      {groupedByAsset.map(([assetPath, group]) => (
        <DoorAssetInstancedGroup
          key={assetPath}
          assetPath={assetPath}
          assetScale={group.assetScale}
          assetYOffset={group.assetYOffset}
          doors={group.items}
          tileSize={tileSize}
          onOpenDoorIntent={onOpenDoorIntent}
        />
      ))}
      {resolved.map((d) => (
        <DoorHitboxOverlay
          key={d.item.doorId}
          door={d}
          tileSize={tileSize}
          onOpenDoorIntent={onOpenDoorIntent}
        />
      ))}
    </group>
  );
}
