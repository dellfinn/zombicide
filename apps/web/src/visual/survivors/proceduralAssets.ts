import * as THREE from "three";
import { DEFAULT_MINIATURE_BASE_HEIGHT, DEFAULT_MINIATURE_BASE_RADIUS } from "./constants.ts";

export interface ProceduralGeometryLibrary {
  readonly basePlinth: THREE.CylinderGeometry;
  readonly baseRing: THREE.CylinderGeometry;
  readonly baseTopCap: THREE.CylinderGeometry;
  readonly selectionRing: THREE.RingGeometry;
  readonly activeTurnRing: THREE.RingGeometry;
  readonly activeBeacon: THREE.OctahedronGeometry;
  readonly leg: THREE.CapsuleGeometry;
  readonly boot: THREE.SphereGeometry;
  readonly detail: THREE.SphereGeometry;
  readonly pin: THREE.CylinderGeometry;
  readonly strap: THREE.BoxGeometry;
  readonly torso: THREE.LatheGeometry;
  readonly belt: THREE.CylinderGeometry;
  readonly shoulder: THREE.SphereGeometry;
  readonly cloak: THREE.BufferGeometry;
  readonly arm: THREE.CapsuleGeometry;
  readonly head: THREE.SphereGeometry;
  readonly hood: THREE.SphereGeometry;
  readonly fold: THREE.CapsuleGeometry;
  readonly swordBlade: THREE.BufferGeometry;
  readonly swordGuard: THREE.BoxGeometry;
  readonly swordHilt: THREE.CylinderGeometry;
  readonly daggerBlade: THREE.ConeGeometry;
  readonly shieldBody: THREE.CylinderGeometry;
  readonly shieldBoss: THREE.SphereGeometry;
  readonly staffShaft: THREE.CylinderGeometry;
  readonly staffCrystal: THREE.OctahedronGeometry;
  readonly hammerHead: THREE.BoxGeometry;
  readonly bowArc: THREE.TorusGeometry;
}

export interface ProceduralResourcePool {
  readonly geometries: ProceduralGeometryLibrary;
  readonly dispose: () => void;
}

function createCloak(): THREE.BufferGeometry {
  const rows = 9;
  const columns = 20;
  const points: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= rows; y++) {
    const t = y / rows;
    for (let x = 0; x <= columns; x++) {
      const u = x / columns;
      const angle = (u - 0.5) * Math.PI * 1.18;
      const flare = 0.168 + 0.15 * t;
      const ripple = 0.023 * Math.sin(u * Math.PI * 9) * t;
      points.push(
        Math.sin(angle) * (flare + ripple),
        0.33 - 0.66 * t + 0.075 * t * (2 * u - 1),
        -Math.cos(angle) * (0.18 + 0.07 * t + ripple) - 0.065 * t,
      );
      if (y > 0 && x > 0) {
        const a = y * (columns + 1) + x;
        const b = a - 1;
        const c = a - columns - 1;
        const d = c - 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createSwordBlade(): THREE.ExtrudeGeometry {
  const outline = new THREE.Shape();
  outline.moveTo(-0.028, 0);
  outline.lineTo(0.028, 0);
  outline.lineTo(0.02, 0.54);
  outline.lineTo(0, 0.69);
  outline.lineTo(-0.02, 0.54);
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline, {
    depth: 0.014,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: 0.004,
    bevelSegments: 1,
  });
}

function createBaseAndRingGeometries(r: number) {
  const plinthH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.56;
  const ringH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.34;
  const capH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.14;
  return {
    basePlinth: new THREE.CylinderGeometry(r * 0.96, r, plinthH, 24),
    baseRing: new THREE.CylinderGeometry(r * 0.94, r * 0.96, ringH, 24),
    baseTopCap: new THREE.CylinderGeometry(r * 0.84, r * 0.88, capH, 24),
    selectionRing: new THREE.RingGeometry(r * 1.08, r * 1.24, 32),
    activeTurnRing: new THREE.RingGeometry(r * 1.24, r * 1.44, 32),
    activeBeacon: new THREE.OctahedronGeometry(0.075, 0),
  };
}

function createBodyAndWeaponGeometries() {
  const torsoProfile: readonly (readonly [number, number])[] = [
    [0, -0.22],
    [0.14, -0.22],
    [0.145, -0.155],
    [0.153, -0.08],
    [0.171, 0.03],
    [0.198, 0.12],
    [0.178, 0.19],
    [0.098, 0.225],
    [0, 0.225],
  ];
  return {
    leg: new THREE.CapsuleGeometry(0.058, 0.16, 5, 10),
    boot: new THREE.SphereGeometry(1, 12, 8),
    detail: new THREE.SphereGeometry(1, 12, 10),
    pin: new THREE.CylinderGeometry(0.022, 0.022, 0.022, 10),
    strap: new THREE.BoxGeometry(0.055, 0.33, 0.018),
    torso: new THREE.LatheGeometry(
      torsoProfile.map(([rad, y]) => new THREE.Vector2(rad, y)),
      20,
    ),
    belt: new THREE.CylinderGeometry(0.151, 0.147, 0.055, 20),
    shoulder: new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.67),
    cloak: createCloak(),
    arm: new THREE.CapsuleGeometry(0.053, 0.09, 5, 10),
    head: new THREE.SphereGeometry(0.125, 18, 14),
    hood: new THREE.SphereGeometry(
      0.152,
      20,
      16,
      Math.PI * 0.83,
      Math.PI * 1.34,
      0,
      Math.PI * 0.86,
    ),
    fold: new THREE.CapsuleGeometry(0.021, 0.19, 4, 8),
    swordBlade: createSwordBlade(),
    swordGuard: new THREE.BoxGeometry(0.24, 0.05, 0.06),
    swordHilt: new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8),
    daggerBlade: new THREE.ConeGeometry(0.04, 0.36, 4),
    shieldBody: new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16),
    shieldBoss: new THREE.SphereGeometry(0.08, 10, 8),
    staffShaft: new THREE.CylinderGeometry(0.028, 0.032, 1.28, 8),
    staffCrystal: new THREE.OctahedronGeometry(0.1, 0),
    hammerHead: new THREE.BoxGeometry(0.28, 0.16, 0.16),
    bowArc: new THREE.TorusGeometry(0.32, 0.024, 8, 18, Math.PI * 1.15),
  };
}

export function createProceduralResourcePool(
  baseRadius: number = DEFAULT_MINIATURE_BASE_RADIUS,
): ProceduralResourcePool {
  const r = Math.max(0.18, baseRadius);
  const base = createBaseAndRingGeometries(r);
  const body = createBodyAndWeaponGeometries();
  const geometries: ProceduralGeometryLibrary = { ...base, ...body };
  const disposableGeometries: readonly THREE.BufferGeometry[] = [
    ...Object.values(base),
    ...Object.values(body),
  ];

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const geometry of disposableGeometries) {
      geometry.dispose();
    }
  };

  return { geometries, dispose };
}

export function disposeObject3DResources(root: THREE.Object3D): void {
  const seenTextures = new Set<THREE.Texture>();
  const seenMaterials = new Set<THREE.Material>();
  const seenGeometries = new Set<object>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;

    if (obj.geometry instanceof THREE.BufferGeometry && !seenGeometries.has(obj.geometry)) {
      seenGeometries.add(obj.geometry);
      obj.geometry.dispose();
    }

    const materials: unknown[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of materials) {
      if (!(mat instanceof THREE.Material) || seenMaterials.has(mat)) continue;
      seenMaterials.add(mat);

      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture && !seenTextures.has(value)) {
          seenTextures.add(value);
          value.dispose();
        }
      }
      mat.dispose();
    }
  });
}
