import { Html } from "../HtmlOverlay";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { PointLight, QuadraticBezierCurve3, Vector3 } from "three";
import { useCamera } from "../camera/CameraContext";
import { useReducedMotion } from "./Atmosphere";
import { resolveCombatVfxPreset } from "./boardEvents";
import { CombatQuarksEffects } from "./CombatQuarksEffects";
import { createEventTrailMaterial } from "./eventTrailShaders";
import { useBoardEffects, type EventCue } from "./useBoardEffects";
import {
  resolveVfxRecipe,
  resolveZombieImpactProfile,
  type VfxQualityTier,
  type VfxRecipe,
} from "./vfxCatalog";
import { VfxParticlePool } from "./vfxParticlePool";
import { VfxSignatureMesh } from "./VfxSignatureMesh";
import styles from "./EventEffects.module.css";

export { createEventTrailMaterial, useBoardEffects };

export const EVENT_LIGHT_POOL_SIZE = 2;

const MAX_SHAKE_INTENSITY = 0.2;

interface ArcItem {
  readonly id: string;
  readonly curve: QuadraticBezierCurve3;
  readonly start: number;
}

function buildCueArcs(cue: EventCue): readonly ArcItem[] {
  return cue.points.slice(1).map((to, i) => {
    const from = cue.points[i];
    const a = new Vector3(from[0], from[1], from[2]);
    const b = new Vector3(to[0], to[1], to[2]);
    const mid = a.clone().lerp(b, 0.5);
    mid.y += Math.min(4, a.distanceTo(b) * 0.68);
    return {
      id: `${cue.id}:${from[0].toFixed(3)},${from[2].toFixed(3)}->${to[0].toFixed(3)},${to[2].toFixed(3)}:${i}`,
      curve: new QuadraticBezierCurve3(a, mid, b),
      start: 0.32 + 1.12 * i,
    };
  });
}

function Arc({
  curve,
  start,
  elapsed,
}: {
  readonly curve: QuadraticBezierCurve3;
  readonly start: number;
  readonly elapsed: { current: number };
}) {
  const handles = useMemo(() => createEventTrailMaterial(), []);

  useEffect(
    () => () => {
      handles.material.dispose();
    },
    [handles],
  );

  useFrame(() => {
    const t = (elapsed.current - start) / 1.12;
    handles.headUniform.value = t > 1 ? 1 + (t - 1) * 1.7 : t;
  });

  return (
    <mesh material={handles.material}>
      <tubeGeometry args={[curve, 64, 0.093, 16, false]} />
    </mesh>
  );
}

function resolveGroupName(cue: EventCue): string {
  if (cue.vfxId !== undefined) return `vfx-${cue.vfxId}`;
  if (cue.kind === "wave") return "portal-wave";
  if (cue.kind === "door") return "door-dust";
  return cue.xp !== undefined && cue.xp > 0 ? "xp-reward" : "combat-hit";
}

function resolveLightEnvelope(elapsedSec: number, recipe: VfxRecipe): number {
  const { anticipationSec, impactSec, dissipationSec } = recipe.timing;
  if (elapsedSec < anticipationSec) {
    const u = anticipationSec > 0 ? elapsedSec / anticipationSec : 1;
    return 0.25 + 0.45 * u;
  }
  const impactElapsed = elapsedSec - anticipationSec;
  if (impactElapsed <= impactSec) {
    return 1.0;
  }
  const dissElapsed = impactElapsed - impactSec;
  const u = dissipationSec > 0 ? Math.min(1, dissElapsed / dissipationSec) : 1;
  return (1 - u) * (1 - u);
}

function updateCueFrame(params: {
  readonly cue: EventCue;
  readonly arcs: readonly ArcItem[];
  readonly recipe: VfxRecipe | null;
  readonly fallbackPreset: ReturnType<typeof resolveCombatVfxPreset>;
  readonly hasFloatingLabel: boolean;
  readonly light: PointLight | null;
  readonly label: HTMLSpanElement | null;
  readonly elapsed: { current: number };
  readonly delta: number;
  readonly finish: (id: number) => void;
  readonly invalidate: () => void;
}): void {
  const {
    cue,
    arcs,
    recipe,
    fallbackPreset,
    hasFloatingLabel,
    light,
    label,
    elapsed,
    delta,
    finish,
    invalidate,
  } = params;
  const t = (elapsed.current += Math.min(delta, 0.05));
  const baseDur = recipe ? recipe.durationSec : fallbackPreset.durationSec;
  const duration =
    cue.kind === "wave"
      ? Math.max(baseDur, 1.55 + arcs.length * 1.12)
      : hasFloatingLabel
        ? Math.max(1.85, baseDur + 0.35)
        : Math.max(0.85, baseDur + 0.15);

  if (t >= duration) {
    if (light) light.intensity = 0;
    finish(cue.id);
    return;
  }
  if (label) {
    label.style.opacity = String(Math.min(1, (duration - t) * 2.1));
    label.style.transform = `translateY(-${t * 26}px)`;
  }
  if (light) {
    const travel = Math.max(0, t - 0.32) / 1.12;
    const index = Math.floor(travel);
    const lastPoint = cue.points.at(-1);
    if (index >= 0 && index < arcs.length) {
      arcs[index].curve.getPoint(travel - index, light.position);
    } else if (lastPoint) {
      light.position.set(lastPoint[0], lastPoint[1], lastPoint[2]);
    }
    light.position.y += 0.62;
    if (recipe) {
      light.intensity = resolveLightEnvelope(t, recipe) * recipe.lightIntensity;
    } else {
      light.intensity = Math.min(1, (duration - t) * 1.5) * fallbackPreset.lightIntensity;
    }
  }
  invalidate();
}

function configurePointLight(light: PointLight, color: string, distance: number): void {
  light.color.set(color);
  light.distance = distance;
}

function resetPointLight(light: PointLight): void {
  light.intensity = 0;
}

function resolveBadgeClass(tone: EventCue["badgeTone"]): string {
  switch (tone) {
    case "crit":
      return `${styles.badge} ${styles.badgeCrit}`;
    case "block":
      return `${styles.badge} ${styles.badgeBlock}`;
    case "miss":
      return `${styles.badge} ${styles.badgeMiss}`;
    case "levelup":
      return `${styles.badge} ${styles.badgeLevelUp}`;
    default:
      return styles.xp;
  }
}

function useEventCueLifecycle(params: {
  readonly cue: EventCue;
  readonly arcs: readonly ArcItem[];
  readonly recipe: VfxRecipe | null;
  readonly deathRecipe: VfxRecipe | null;
  readonly fallbackPreset: ReturnType<typeof resolveCombatVfxPreset>;
  readonly hasFloatingLabel: boolean;
  readonly reduced: boolean;
  readonly light: React.RefObject<PointLight | null> | null;
  readonly label: React.RefObject<HTMLSpanElement | null>;
  readonly elapsed: { current: number };
  readonly finish: (id: number) => void;
  readonly sharedPool?: VfxParticlePool | null;
  readonly quality: VfxQualityTier;
}) {
  const {
    cue,
    arcs,
    recipe,
    deathRecipe,
    fallbackPreset,
    hasFloatingLabel,
    reduced,
    light,
    label,
    elapsed,
    finish,
    sharedPool,
    quality,
  } = params;
  const cameraContext = useCamera();
  const invalidate = useThree((state) => state.invalidate);

  const lightColor = recipe ? recipe.lightColor : fallbackPreset.lightColor;
  const lightDistance = recipe ? recipe.lightDistance : fallbackPreset.lightDistance;
  const shakeBase = recipe ? recipe.shake : fallbackPreset.shake;
  const shakeMultiplier =
    cue.zombieClass !== undefined ? resolveZombieImpactProfile(cue.zombieClass).shakeScale : 1;
  const shakeIntensity = Math.min(
    MAX_SHAKE_INTENSITY,
    shakeBase.intensity * shakeMultiplier * (cue.isCritical ? 1.25 : 1),
  );
  const shakeDurationMs = Math.round(shakeBase.durationMs * (cue.isCritical ? 1.15 : 1));
  const shakeDelayMs = Math.round((recipe?.timing.anticipationSec ?? 0) * 1000);

  useEffect(() => {
    const targetLight = light?.current;
    if (!targetLight) return () => {};
    configurePointLight(targetLight, lightColor, lightDistance);
    return () => {
      resetPointLight(targetLight);
    };
  }, [light, lightColor, lightDistance]);

  // Spawn particles directly into the shared GPU pool (zero allocations per attack)
  useEffect(() => {
    if (reduced || !sharedPool || !recipe || cue.points.length === 0) return;
    for (let i = 0; i < cue.points.length; i += 1) {
      sharedPool.spawnRecipe({
        recipe,
        target: cue.points[i],
        origin: cue.origin,
        zombieClass: cue.zombieClass,
        scale: cue.scale ?? 1,
        seed: cue.id * 31 + i * 7,
        quality,
      });
      if (deathRecipe) {
        sharedPool.spawnRecipe({
          recipe: deathRecipe,
          target: cue.points[i],
          origin: cue.origin,
          zombieClass: cue.zombieClass,
          scale: cue.scale ?? 1,
          seed: cue.id * 97 + i * 13 + 5,
          quality,
        });
      }
    }
    invalidate();
  }, [cue, recipe, deathRecipe, sharedPool, reduced, quality, invalidate]);

  // Trigger proportional camera shake aligned with the impact moment
  useEffect(() => {
    if (reduced || shakeIntensity <= 0 || shakeDurationMs <= 0) return () => {};
    if (shakeDelayMs <= 16) {
      cameraContext?.shake?.(shakeIntensity, shakeDurationMs);
      invalidate();
      return () => {};
    }
    const timer = window.setTimeout(() => {
      cameraContext?.shake?.(shakeIntensity, shakeDurationMs);
      invalidate();
    }, shakeDelayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [shakeIntensity, shakeDurationMs, shakeDelayMs, reduced, cameraContext, invalidate]);

  useEffect(() => {
    if (!reduced) return () => {};
    const timer = window.setTimeout(
      () => {
        finish(cue.id);
      },
      hasFloatingLabel ? 1600 : 850,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [cue.id, finish, hasFloatingLabel, reduced]);

  useFrame((_, delta) => {
    if (reduced) return;
    updateCueFrame({
      cue,
      arcs,
      recipe,
      fallbackPreset,
      hasFloatingLabel,
      light: light?.current ?? null,
      label: label.current,
      elapsed,
      delta,
      finish,
      invalidate,
    });
  });
}

export function EventEffects({
  cue,
  finish,
  pooledLightRef,
  sharedPool,
  quality = "high",
}: {
  readonly cue: EventCue;
  readonly finish: (id: number) => void;
  readonly pooledLightRef?: React.RefObject<PointLight | null> | null;
  readonly sharedPool?: VfxParticlePool | null;
  readonly quality?: VfxQualityTier;
}) {
  const ownLight = useRef<PointLight>(null);
  const activeLightRef = pooledLightRef === undefined ? ownLight : pooledLightRef;
  const elapsed = useRef(0);
  const label = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();

  const recipe = useMemo(
    () => (cue.vfxId !== undefined ? resolveVfxRecipe(cue.vfxId) : null),
    [cue.vfxId],
  );
  const deathRecipe = useMemo(
    () => (cue.deathVfxId !== undefined ? resolveVfxRecipe(cue.deathVfxId) : null),
    [cue.deathVfxId],
  );
  const fallbackPreset = useMemo(() => resolveCombatVfxPreset(cue.kind), [cue.kind]);
  const arcs = useMemo(() => buildCueArcs(cue), [cue]);
  const floatingText =
    cue.badgeText ?? (cue.xp !== undefined && cue.xp > 0 ? `+${cue.xp} XP` : null);
  const hasFloatingLabel = floatingText !== null;

  useEventCueLifecycle({
    cue,
    arcs,
    recipe,
    deathRecipe,
    fallbackPreset,
    hasFloatingLabel,
    reduced,
    light: activeLightRef,
    label,
    elapsed,
    finish,
    sharedPool,
    quality,
  });

  const usePooledEngine = sharedPool !== undefined && sharedPool !== null && recipe !== null;
  const primaryTarget = cue.points[0];

  return (
    <group name={resolveGroupName(cue)}>
      {pooledLightRef === undefined && (
        <pointLight
          ref={ownLight}
          color={recipe ? recipe.lightColor : fallbackPreset.lightColor}
          distance={recipe ? recipe.lightDistance : fallbackPreset.lightDistance}
          intensity={0}
        />
      )}
      {!reduced &&
        arcs.map((arc) => (
          <Arc key={arc.id} curve={arc.curve} elapsed={elapsed} start={arc.start} />
        ))}
      {!reduced && usePooledEngine && primaryTarget !== undefined ? (
        <>
          <VfxSignatureMesh
            recipe={recipe}
            target={primaryTarget}
            origin={cue.origin}
            elapsedRef={elapsed}
            scale={cue.scale ?? 1}
          />
          {deathRecipe && deathRecipe.signature !== "none" ? (
            <VfxSignatureMesh
              recipe={deathRecipe}
              target={primaryTarget}
              origin={cue.origin}
              elapsedRef={elapsed}
              scale={cue.scale ?? 1}
            />
          ) : null}
        </>
      ) : null}
      {!reduced && !usePooledEngine ? (
        <CombatQuarksEffects kind={cue.kind} points={cue.points} reduced={reduced} />
      ) : null}
      {hasFloatingLabel && primaryTarget !== undefined ? (
        <Html
          position={[primaryTarget[0], 1.28, primaryTarget[2]]}
          center
          zIndexRange={[110, 90]}
          style={{ pointerEvents: "none" }}
        >
          <span ref={label} className={resolveBadgeClass(cue.badgeTone)}>
            {floatingText}
          </span>
        </Html>
      ) : null}
    </group>
  );
}

export function EventEffectsLayer({
  cues,
  finish,
  quality = "high",
}: {
  readonly cues: readonly EventCue[];
  readonly finish: (id: number) => void;
  readonly quality?: VfxQualityTier;
}) {
  const lightSlot0 = useRef<PointLight>(null);
  const lightSlot1 = useRef<PointLight>(null);
  const poolRefs = useMemo(() => [lightSlot0, lightSlot1] as const, []);
  const invalidate = useThree((state) => state.invalidate);
  const reduced = useReducedMotion();

  // Single pooled GPU InstancedMesh particle runtime reused across all combat/magic/zombie cues
  const particlePool = useMemo(() => new VfxParticlePool(quality), [quality]);

  useEffect(
    () => () => {
      particlePool.dispose();
    },
    [particlePool],
  );

  useFrame((_, delta) => {
    if (reduced) return;
    if (particlePool.update(delta)) {
      invalidate();
    }
  });

  return (
    <group name="event-effects-layer">
      <pointLight ref={lightSlot0} color="#ff9340" distance={1} intensity={0} />
      <pointLight ref={lightSlot1} color="#ff9340" distance={1} intensity={0} />
      {!reduced ? <primitive object={particlePool.root} /> : null}
      {cues.map((cue, index) => (
        <EventEffects
          key={cue.id}
          cue={cue}
          finish={finish}
          pooledLightRef={index < EVENT_LIGHT_POOL_SIZE ? poolRefs[index] : null}
          sharedPool={particlePool}
          quality={quality}
        />
      ))}
    </group>
  );
}
