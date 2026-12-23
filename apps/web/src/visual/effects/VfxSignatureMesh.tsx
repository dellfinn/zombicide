import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Mesh,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  type Group,
} from "three";
import type { WorldVec3 } from "../board";
import type { VfxRecipe } from "./vfxCatalog";
import {
  createVfxGlowMaterial,
  createVfxPillarMaterial,
  createVfxShockwaveMaterial,
  createVfxSlashMaterial,
} from "./vfxShaders";

export interface VfxSignatureMeshProps {
  readonly recipe: VfxRecipe;
  readonly target: WorldVec3;
  readonly origin?: WorldVec3;
  readonly elapsedRef: { current: number };
  readonly scale?: number;
}

function computeYaw(origin: WorldVec3 | undefined, target: WorldVec3): number {
  if (!origin) return 0;
  const dx = target[0] - origin[0];
  const dz = target[2] - origin[2];
  if (Math.hypot(dx, dz) < 1e-4) return 0;
  return Math.atan2(dx, dz);
}

function buildCurvedSlashGeometry(radius: number, thickness: number, arcRad: number): BufferGeometry {
  const segs = 28;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const angle = -arcRad * 0.5 + u * arcRad;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const taper = Math.sin(u * Math.PI);
    const rInner = Math.max(0.18, radius - thickness * (0.35 + 0.65 * taper));
    const rOuter = radius + thickness * 0.45 * taper;
    const camberY = taper * 0.16;

    const vi = i * 2;
    positions[vi * 3] = sinA * rInner;
    positions[vi * 3 + 1] = -camberY * 0.4;
    positions[vi * 3 + 2] = cosA * rInner - radius * 0.25;
    uvs[vi * 2] = u;
    uvs[vi * 2 + 1] = 0;

    positions[(vi + 1) * 3] = sinA * rOuter;
    positions[(vi + 1) * 3 + 1] = camberY;
    positions[(vi + 1) * 3 + 2] = cosA * rOuter - radius * 0.25;
    uvs[(vi + 1) * 2] = u;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < segs) {
      indices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute("position", new BufferAttribute(positions, 3));
  geom.setAttribute("uv", new BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildLightningRibbonGeometry(
  origin: WorldVec3,
  target: WorldVec3,
  seed: number,
  width: number,
): BufferGeometry {
  const segs = 14;
  // Crossed X-ribbon (horizontal + vertical planes) so lightning is bright from overhead AND side cameras
  const positions = new Float32Array((segs + 1) * 4 * 3);
  const uvs = new Float32Array((segs + 1) * 4 * 2);
  const indices: number[] = [];

  const ox = origin[0];
  const oy = origin[1] + 0.78;
  const oz = origin[2];
  const tx = target[0];
  const ty = target[1] + 0.66;
  const tz = target[2];

  const dx = tx - ox;
  const dz = tz - oz;
  const lenXZ = Math.hypot(dx, dz) || 1;
  const perpX = -dz / lenXZ;
  const perpZ = dx / lenXZ;

  let s = (seed * 1664525 + 1013904223) >>> 0;
  const nextRand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const envelope = Math.sin(t * Math.PI);
    const jitterSide = envelope * 0.3 * nextRand();
    const jitterY = envelope * 0.22 * nextRand();
    const cx = ox + dx * t + perpX * jitterSide;
    const cy = oy + (ty - oy) * t + 0.26 * envelope + jitterY;
    const cz = oz + dz * t + perpZ * jitterSide;
    const halfW = width * (0.5 + 0.55 * envelope);

    // Plane A (horizontal - visible from top-down camera)
    const va = i * 4;
    positions[va * 3] = cx - perpX * halfW;
    positions[va * 3 + 1] = cy;
    positions[va * 3 + 2] = cz - perpZ * halfW;
    uvs[va * 2] = t;
    uvs[va * 2 + 1] = 0;

    positions[(va + 1) * 3] = cx + perpX * halfW;
    positions[(va + 1) * 3 + 1] = cy;
    positions[(va + 1) * 3 + 2] = cz + perpZ * halfW;
    uvs[(va + 1) * 2] = t;
    uvs[(va + 1) * 2 + 1] = 1;

    // Plane B (vertical - visible from side camera)
    positions[(va + 2) * 3] = cx;
    positions[(va + 2) * 3 + 1] = cy - halfW;
    positions[(va + 2) * 3 + 2] = cz;
    uvs[(va + 2) * 2] = t;
    uvs[(va + 2) * 2 + 1] = 0;

    positions[(va + 3) * 3] = cx;
    positions[(va + 3) * 3 + 1] = cy + halfW;
    positions[(va + 3) * 3 + 2] = cz;
    uvs[(va + 3) * 2] = t;
    uvs[(va + 3) * 2 + 1] = 1;

    if (i < segs) {
      const nb = (i + 1) * 4;
      indices.push(va, va + 1, nb, va + 1, nb + 1, nb);
      indices.push(va + 2, va + 3, nb + 2, va + 3, nb + 3, nb + 2);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute("position", new BufferAttribute(positions, 3));
  geom.setAttribute("uv", new BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function SlashSignature({
  recipe,
  target,
  origin,
  elapsedRef,
  scale = 1,
}: VfxSignatureMeshProps) {
  const isDouble = recipe.signature === "double_slash";
  const isHeavy = recipe.signature === "heavy_cleave";
  const isWhiff = recipe.signature === "whiff_arc";
  const yaw = useMemo(() => computeYaw(origin, target), [origin, target]);

  const geomA = useMemo(
    () =>
      buildCurvedSlashGeometry(
        (isHeavy ? 1.15 : 0.86) * recipe.signatureScale * scale,
        (isHeavy ? 0.44 : isWhiff ? 0.22 : 0.34) * scale,
        isHeavy ? Math.PI * 1.25 : Math.PI * 0.96,
      ),
    [isHeavy, isWhiff, recipe.signatureScale, scale],
  );

  const handlesA = useMemo(() => createVfxSlashMaterial(), []);
  const handlesB = useMemo(() => (isDouble ? createVfxSlashMaterial() : null), [isDouble]);
  const meshARef = useRef<Mesh>(null);
  const meshBRef = useRef<Mesh>(null);

  useEffect(() => {
    const [pr, pg, pb] = recipe.primaryColor;
    const [sr, sg, sb] = recipe.secondaryColor;
    handlesA.uPrimary.value.set(pr, pg, pb);
    handlesA.uSecondary.value.set(sr, sg, sb);
    if (handlesB) {
      handlesB.uPrimary.value.set(pr, pg, pb);
      handlesB.uSecondary.value.set(sr, sg, sb);
    }
  }, [handlesA, handlesB, recipe.primaryColor, recipe.secondaryColor]);

  useEffect(
    () => () => {
      geomA.dispose();
      handlesA.material.dispose();
      handlesB?.material.dispose();
    },
    [geomA, handlesA, handlesB],
  );

  useFrame(() => {
    const t = elapsedRef.current;
    const sweepDur = Math.max(0.24, recipe.timing.anticipationSec + recipe.timing.impactSec * 1.85);
    const pA = Math.min(1.25, t / sweepDur);
    handlesA.uProgress.value = pA;
    const fadeA = pA < 0.78 ? 1 : Math.max(0, 1 - (pA - 0.78) / 0.47);
    handlesA.uOpacity.value = (isWhiff ? 0.55 : 1.0) * fadeA;
    if (meshARef.current) {
      meshARef.current.visible = fadeA > 0.01;
    }

    if (handlesB && meshBRef.current) {
      const tB = Math.max(0, t - 0.08);
      const pB = Math.min(1.25, tB / sweepDur);
      handlesB.uProgress.value = pB;
      const fadeB = t < 0.08 ? 0 : pB < 0.78 ? 1 : Math.max(0, 1 - (pB - 0.78) / 0.47);
      handlesB.uOpacity.value = fadeB;
      meshBRef.current.visible = fadeB > 0.01;
    }
  });

  return (
    <group position={[target[0], target[1] + 0.68 * scale, target[2]]} rotation={[0, yaw + Math.PI, 0]}>
      <mesh
        ref={meshARef}
        geometry={geomA}
        material={handlesA.material}
        rotation={[isHeavy ? 0.34 : 0.44, 0, isHeavy ? -0.22 : 0.3]}
        renderOrder={27}
      />
      {handlesB ? (
        <mesh
          ref={meshBRef}
          geometry={geomA}
          material={handlesB.material}
          rotation={[-0.36, 0.2, -0.42]}
          renderOrder={27}
        />
      ) : null}
    </group>
  );
}

function ShockwaveSignature({ recipe, target, elapsedRef, scale = 1 }: VfxSignatureMeshProps) {
  const geom = useMemo(() => new PlaneGeometry(2.1 * recipe.signatureScale * scale, 2.1 * recipe.signatureScale * scale), [recipe.signatureScale, scale]);
  const handles = useMemo(() => createVfxShockwaveMaterial(), []);
  const meshRef = useRef<Mesh>(null);

  useEffect(() => {
    const [pr, pg, pb] = recipe.primaryColor;
    const [sr, sg, sb] = recipe.secondaryColor;
    handles.uPrimary.value.set(pr, pg, pb);
    handles.uSecondary.value.set(sr, sg, sb);
  }, [handles, recipe.primaryColor, recipe.secondaryColor]);

  useEffect(
    () => () => {
      geom.dispose();
      handles.material.dispose();
    },
    [geom, handles],
  );

  useFrame(() => {
    const t = elapsedRef.current - recipe.timing.anticipationSec;
    const activeDur = Math.max(0.22, recipe.timing.impactSec + recipe.timing.dissipationSec * 0.75);
    if (t < 0 || t > activeDur) {
      handles.uOpacity.value = 0;
      if (meshRef.current) meshRef.current.visible = false;
      return;
    }
    const norm = t / activeDur;
    // Fast punchy expansion (easeOutCubic)
    const eased = 1 - Math.pow(1 - norm, 3);
    handles.uProgress.value = eased;
    handles.uOpacity.value = (1 - norm) * (1 - norm);
    if (meshRef.current) meshRef.current.visible = true;
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geom}
      material={handles.material}
      position={[target[0], target[1] + 0.06, target[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={22}
    />
  );
}

function PillarSignature({ recipe, target, elapsedRef, scale = 1 }: VfxSignatureMeshProps) {
  const isFire = recipe.signature === "fire_column";
  const radius = (isFire ? 0.62 : 0.48) * recipe.signatureScale * scale;
  const height = (isFire ? 2.45 : 2.15) * scale;
  const geom = useMemo(() => new CylinderGeometry(radius * 0.82, radius, height, 24, 1, true), [radius, height]);
  const ringGeom = useMemo(() => new PlaneGeometry(radius * 3.4, radius * 3.4), [radius]);
  const handles = useMemo(() => createVfxPillarMaterial(), []);
  const ringHandles = useMemo(() => createVfxShockwaveMaterial(), []);
  const meshRef = useRef<Mesh>(null);
  const ringRef = useRef<Mesh>(null);

  useEffect(() => {
    const [pr, pg, pb] = recipe.primaryColor;
    const [sr, sg, sb] = recipe.secondaryColor;
    handles.uPrimary.value.set(pr, pg, pb);
    handles.uSecondary.value.set(sr, sg, sb);
    ringHandles.uPrimary.value.set(pr, pg, pb);
    ringHandles.uSecondary.value.set(sr, sg, sb);
  }, [handles, ringHandles, recipe.primaryColor, recipe.secondaryColor]);

  useEffect(
    () => () => {
      geom.dispose();
      ringGeom.dispose();
      handles.material.dispose();
      ringHandles.material.dispose();
    },
    [geom, ringGeom, handles, ringHandles],
  );

  useFrame(() => {
    const t = elapsedRef.current;
    const total = recipe.durationSec;
    const norm = Math.min(1, t / Math.max(0.1, total));
    const fadeIn = Math.min(1, t / Math.max(0.06, recipe.timing.anticipationSec + 0.06));
    const fadeOut = norm > 0.45 ? Math.max(0, 1 - (norm - 0.45) / 0.55) : 1;

    handles.uProgress.value = norm;
    handles.uOpacity.value = fadeIn * fadeOut * fadeOut * 0.92;
    if (meshRef.current) {
      const sXZ = 0.72 + fadeIn * 0.28 + norm * 0.25;
      meshRef.current.scale.set(sXZ, 0.55 + fadeIn * 0.45, sXZ);
      meshRef.current.rotation.y = t * (isFire ? 2.2 : 1.5);
      meshRef.current.visible = fadeOut > 0.01;
    }

    ringHandles.uProgress.value = Math.min(1, 1 - Math.pow(1 - norm, 2.6));
    ringHandles.uOpacity.value = fadeIn * fadeOut * 0.85;
    if (ringRef.current) ringRef.current.visible = fadeOut > 0.01;
  });

  return (
    <group position={[target[0], target[1], target[2]]}>
      <mesh
        ref={meshRef}
        geometry={geom}
        material={handles.material}
        position={[0, height * 0.5 + 0.05, 0]}
        renderOrder={24}
      />
      <mesh
        ref={ringRef}
        geometry={ringGeom}
        material={ringHandles.material}
        position={[0, 0.06, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={22}
      />
    </group>
  );
}

function ProjectileSignature({
  recipe,
  target,
  origin,
  elapsedRef,
  scale = 1,
}: VfxSignatureMeshProps) {
  const isOrb = recipe.signature === "projectile_orb";
  const isVolley = recipe.signature === "projectile_volley";
  const isArrow = recipe.signature === "projectile_arrow";
  const effectiveOrigin: WorldVec3 = useMemo(
    () => origin ?? [target[0], target[1], target[2] + 2.4 * scale],
    [origin, target, scale],
  );
  const yaw = useMemo(() => computeYaw(effectiveOrigin, target), [effectiveOrigin, target]);

  const projGeom = useMemo(
    () =>
      isOrb
        ? new SphereGeometry(0.16 * recipe.signatureScale * scale, 14, 12)
        : new CylinderGeometry(0.022 * scale, 0.042 * scale, (isArrow ? 0.72 : 0.54) * scale, 8),
    [isOrb, isArrow, recipe.signatureScale, scale],
  );
  const impactRingGeom = useMemo(
    () => new PlaneGeometry(1.7 * recipe.signatureScale * scale, 1.7 * recipe.signatureScale * scale),
    [recipe.signatureScale, scale],
  );
  const projHandles = useMemo(() => createVfxGlowMaterial(), []);
  const ringHandles = useMemo(() => createVfxShockwaveMaterial(), []);

  const proj0Ref = useRef<Group>(null);
  const proj1Ref = useRef<Group>(null);
  const proj2Ref = useRef<Group>(null);
  const impactRingRef = useRef<Mesh>(null);

  useEffect(() => {
    const [pr, pg, pb] = recipe.primaryColor;
    const [sr, sg, sb] = recipe.secondaryColor;
    projHandles.uPrimary.value.set(pr, pg, pb);
    projHandles.uSecondary.value.set(sr, sg, sb);
    ringHandles.uPrimary.value.set(pr, pg, pb);
    ringHandles.uSecondary.value.set(sr, sg, sb);
  }, [projHandles, ringHandles, recipe.primaryColor, recipe.secondaryColor]);

  useEffect(
    () => () => {
      projGeom.dispose();
      impactRingGeom.dispose();
      projHandles.material.dispose();
      ringHandles.material.dispose();
    },
    [projGeom, impactRingGeom, projHandles, ringHandles],
  );

  useFrame(() => {
    const t = elapsedRef.current;
    const flightDur = Math.max(0.12, recipe.timing.anticipationSec);
    projHandles.uProgress.value = t / Math.max(0.1, recipe.durationSec);
    projHandles.uOpacity.value = 1;

    const placeProjectile = (
      grp: Group | null,
      staggerSec: number,
      lateralOffset: number,
    ) => {
      if (!grp) return;
      const localT = t - staggerSec;
      if (localT < 0 || localT > flightDur) {
        grp.visible = false;
        return;
      }
      const u = localT / flightDur;
      const arcHeight = (isArrow ? 0.52 : isOrb ? 0.36 : 0.16) * Math.sin(u * Math.PI);
      const px = effectiveOrigin[0] + (target[0] - effectiveOrigin[0]) * u + Math.cos(yaw) * lateralOffset * (1 - u * 0.5);
      const py = effectiveOrigin[1] + 0.72 + (target[1] + 0.58 - (effectiveOrigin[1] + 0.72)) * u + arcHeight;
      const pz = effectiveOrigin[2] + (target[2] - effectiveOrigin[2]) * u - Math.sin(yaw) * lateralOffset * (1 - u * 0.5);
      grp.position.set(px, py, pz);
      grp.visible = true;
    };

    placeProjectile(proj0Ref.current, 0, 0);
    if (isVolley) {
      placeProjectile(proj1Ref.current, 0.055, 0.16);
      placeProjectile(proj2Ref.current, 0.11, -0.16);
    }

    // Impact shockwave triggers precisely when the projectile lands
    const impactT = t - flightDur;
    const impactDur = Math.max(0.2, recipe.timing.impactSec + recipe.timing.dissipationSec * 0.55);
    if (impactRingRef.current) {
      if (impactT < 0 || impactT > impactDur) {
        impactRingRef.current.visible = false;
        ringHandles.uOpacity.value = 0;
      } else {
        const norm = impactT / impactDur;
        ringHandles.uProgress.value = 1 - Math.pow(1 - norm, 3);
        ringHandles.uOpacity.value = (1 - norm) * (1 - norm);
        impactRingRef.current.visible = true;
      }
    }
  });

  const projMeshRotation: readonly [number, number, number] = isOrb
    ? [0, 0, 0]
    : [Math.PI / 2, 0, 0];

  return (
    <group>
      <group ref={proj0Ref} rotation={[0, yaw, 0]}>
        <mesh
          geometry={projGeom}
          material={projHandles.material}
          rotation={projMeshRotation}
          renderOrder={28}
        />
      </group>
      {isVolley ? (
        <>
          <group ref={proj1Ref} rotation={[0, yaw, 0]}>
            <mesh
              geometry={projGeom}
              material={projHandles.material}
              rotation={projMeshRotation}
              renderOrder={28}
            />
          </group>
          <group ref={proj2Ref} rotation={[0, yaw, 0]}>
            <mesh
              geometry={projGeom}
              material={projHandles.material}
              rotation={projMeshRotation}
              renderOrder={28}
            />
          </group>
        </>
      ) : null}
      <mesh
        ref={impactRingRef}
        geometry={impactRingGeom}
        material={ringHandles.material}
        position={[target[0], target[1] + 0.06, target[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        renderOrder={22}
      />
    </group>
  );
}

function LightningSignature({
  recipe,
  target,
  origin,
  elapsedRef,
  scale = 1,
}: VfxSignatureMeshProps) {
  const effectiveOrigin: WorldVec3 = useMemo(
    () => origin ?? [target[0], target[1], target[2] + 2.6 * scale],
    [origin, target, scale],
  );
  const boltA = useMemo(
    () => buildLightningRibbonGeometry(effectiveOrigin, target, 17, 0.08 * scale),
    [effectiveOrigin, target, scale],
  );
  const boltB = useMemo(
    () => buildLightningRibbonGeometry(effectiveOrigin, target, 53, 0.05 * scale),
    [effectiveOrigin, target, scale],
  );
  const ringGeom = useMemo(
    () => new PlaneGeometry(1.9 * recipe.signatureScale * scale, 1.9 * recipe.signatureScale * scale),
    [recipe.signatureScale, scale],
  );
  const boltHandles = useMemo(() => createVfxGlowMaterial(), []);
  const ringHandles = useMemo(() => createVfxShockwaveMaterial(), []);
  const boltARef = useRef<Mesh>(null);
  const boltBRef = useRef<Mesh>(null);
  const ringRef = useRef<Mesh>(null);

  useEffect(() => {
    const [pr, pg, pb] = recipe.primaryColor;
    const [sr, sg, sb] = recipe.secondaryColor;
    boltHandles.uPrimary.value.set(pr, pg, pb);
    boltHandles.uSecondary.value.set(sr, sg, sb);
    ringHandles.uPrimary.value.set(pr, pg, pb);
    ringHandles.uSecondary.value.set(sr, sg, sb);
  }, [boltHandles, ringHandles, recipe.primaryColor, recipe.secondaryColor]);

  useEffect(
    () => () => {
      boltA.dispose();
      boltB.dispose();
      ringGeom.dispose();
      boltHandles.material.dispose();
      ringHandles.material.dispose();
    },
    [boltA, boltB, ringGeom, boltHandles, ringHandles],
  );

  useFrame(() => {
    const t = elapsedRef.current;
    const activeDur = recipe.timing.anticipationSec + recipe.timing.impactSec + 0.14;
    const visible = t <= activeDur;
    const flicker = Math.sin(t * 95) > -0.25 ? 1 : 0.35;
    const fade = visible ? Math.max(0, 1 - t / activeDur) : 0;
    boltHandles.uProgress.value = t;
    boltHandles.uOpacity.value = fade * flicker;
    if (boltARef.current) boltARef.current.visible = visible;
    if (boltBRef.current) boltBRef.current.visible = visible && Math.sin(t * 70) > -0.1;

    const ringNorm = Math.min(1, t / Math.max(0.2, recipe.durationSec * 0.75));
    ringHandles.uProgress.value = 1 - Math.pow(1 - ringNorm, 3);
    ringHandles.uOpacity.value = (1 - ringNorm) * (1 - ringNorm);
    if (ringRef.current) ringRef.current.visible = ringNorm < 0.99;
  });

  return (
    <group>
      <mesh ref={boltARef} geometry={boltA} material={boltHandles.material} renderOrder={28} />
      <mesh ref={boltBRef} geometry={boltB} material={boltHandles.material} renderOrder={28} />
      <mesh
        ref={ringRef}
        geometry={ringGeom}
        material={ringHandles.material}
        position={[target[0], target[1] + 0.06, target[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={22}
      />
    </group>
  );
}

function ShieldDomeSignature({ recipe, target, elapsedRef, scale = 1 }: VfxSignatureMeshProps) {
  const domeGeom = useMemo(
    () => new SphereGeometry(0.62 * recipe.signatureScale * scale, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    [recipe.signatureScale, scale],
  );
  const ringGeom = useMemo(
    () => new RingGeometry(0.45 * scale, 0.72 * scale, 24),
    [scale],
  );
  const domeHandles = useMemo(() => createVfxGlowMaterial(), []);
  const meshRef = useRef<Mesh>(null);
  const ringRef = useRef<Mesh>(null);

  useEffect(() => {
    const [pr, pg, pb] = recipe.primaryColor;
    const [sr, sg, sb] = recipe.secondaryColor;
    domeHandles.uPrimary.value.set(pr, pg, pb);
    domeHandles.uSecondary.value.set(sr, sg, sb);
  }, [domeHandles, recipe.primaryColor, recipe.secondaryColor]);

  useEffect(
    () => () => {
      domeGeom.dispose();
      ringGeom.dispose();
      domeHandles.material.dispose();
    },
    [domeGeom, ringGeom, domeHandles],
  );

  useFrame(() => {
    const t = elapsedRef.current;
    const norm = Math.min(1, t / Math.max(0.15, recipe.durationSec));
    const pop = norm < 0.2 ? norm / 0.2 : 1;
    const fade = norm > 0.3 ? Math.max(0, 1 - (norm - 0.3) / 0.7) : 1;
    domeHandles.uProgress.value = norm;
    domeHandles.uOpacity.value = pop * fade * fade * 0.65;
    if (meshRef.current) {
      meshRef.current.scale.setScalar(0.85 + pop * 0.2 + norm * 0.15);
      meshRef.current.visible = fade > 0.01;
    }
    if (ringRef.current) {
      ringRef.current.scale.setScalar(0.8 + norm * 0.7);
      ringRef.current.visible = fade > 0.01;
    }
  });

  return (
    <group position={[target[0], target[1] + 0.08, target[2]]}>
      <mesh ref={meshRef} geometry={domeGeom} material={domeHandles.material} renderOrder={26} />
      <mesh
        ref={ringRef}
        geometry={ringGeom}
        material={domeHandles.material}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={25}
      />
    </group>
  );
}

export function VfxSignatureMesh(props: VfxSignatureMeshProps) {
  switch (props.recipe.signature) {
    case "slash_arc":
    case "double_slash":
    case "heavy_cleave":
    case "whiff_arc":
      return <SlashSignature {...props} />;
    case "shockwave_ring":
      return <ShockwaveSignature {...props} />;
    case "fire_column":
    case "aura_pillar":
      return <PillarSignature {...props} />;
    case "projectile_arrow":
    case "projectile_bolt":
    case "projectile_volley":
    case "projectile_orb":
      return <ProjectileSignature {...props} />;
    case "lightning_arc":
      return <LightningSignature {...props} />;
    case "shield_dome":
      return <ShieldDomeSignature {...props} />;
    case "none":
      return null;
  }
}
