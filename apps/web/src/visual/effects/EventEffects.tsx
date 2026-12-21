import { Html } from "../HtmlOverlay";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  PointLight,
  QuadraticBezierCurve3,
  ShaderMaterial,
  Vector3,
} from "three";
import { useCamera } from "../camera/CameraContext";
import { useReducedMotion } from "./Atmosphere";
import { resolveCombatVfxPreset } from "./boardEvents";
import { CombatQuarksEffects } from "./CombatQuarksEffects";
import { EVENT_TRAIL_FRAGMENT_SHADER, EVENT_TRAIL_VERTEX_SHADER } from "./eventTrailShaders";
import { useBoardEffects, type EventCue } from "./useBoardEffects";
import styles from "./EventEffects.module.css";

export { EVENT_TRAIL_FRAGMENT_SHADER, EVENT_TRAIL_VERTEX_SHADER, useBoardEffects };

export const EVENT_LIGHT_POOL_SIZE = 2;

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
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ head: { value: 0 } }), []);
  useFrame(() => {
    const t = (elapsed.current - start) / 1.12;
    if (material.current) material.current.uniforms.head.value = t > 1 ? 1 + (t - 1) * 1.7 : t;
  });
  return (
    <mesh>
      <tubeGeometry args={[curve, 64, 0.093, 16, false]} />
      <shaderMaterial
        ref={material}
        transparent
        depthWrite={false}
        toneMapped={false}
        blending={AdditiveBlending}
        uniforms={uniforms}
        vertexShader={EVENT_TRAIL_VERTEX_SHADER}
        fragmentShader={EVENT_TRAIL_FRAGMENT_SHADER}
      />
    </mesh>
  );
}

function resolveGroupName(cue: EventCue): string {
  if (cue.kind === "wave") return "portal-wave";
  if (cue.kind === "door") return "door-dust";
  return cue.xp !== undefined && cue.xp > 0 ? "xp-reward" : "combat-hit";
}

function updateCueFrame(params: {
  readonly cue: EventCue;
  readonly arcs: readonly ArcItem[];
  readonly preset: ReturnType<typeof resolveCombatVfxPreset>;
  readonly hasXp: boolean;
  readonly light: PointLight | null;
  readonly label: HTMLSpanElement | null;
  readonly elapsed: { current: number };
  readonly delta: number;
  readonly finish: (id: number) => void;
  readonly invalidate: () => void;
}): void {
  const { cue, arcs, preset, hasXp, light, label, elapsed, delta, finish, invalidate } = params;
  const t = (elapsed.current += Math.min(delta, 0.1));
  const duration =
    cue.kind === "wave"
      ? 1.55 + arcs.length * 1.12
      : hasXp
        ? 2.15
        : Math.max(1.05, preset.durationSec + 0.15);
  if (t >= duration) {
    if (light) light.intensity = 0;
    finish(cue.id);
    return;
  }
  if (label) {
    label.style.opacity = String(Math.min(1, (duration - t) * 2));
    label.style.transform = `translateY(-${t * 25}px)`;
  }
  if (light) {
    const travel = Math.max(0, t - 0.32) / 1.12;
    const index = Math.floor(travel);
    const lastPoint = cue.points.at(-1);
    if (index >= 0 && index < arcs.length)
      arcs[index].curve.getPoint(travel - index, light.position);
    else if (lastPoint) light.position.set(lastPoint[0], lastPoint[1], lastPoint[2]);
    light.position.y += 0.55;
    light.intensity = Math.min(1, (duration - t) * 1.5) * preset.lightIntensity;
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

function useEventCueLifecycle(params: {
  readonly cue: EventCue;
  readonly arcs: readonly ArcItem[];
  readonly preset: ReturnType<typeof resolveCombatVfxPreset>;
  readonly hasXp: boolean;
  readonly reduced: boolean;
  readonly light: React.RefObject<PointLight | null> | null;
  readonly label: React.RefObject<HTMLSpanElement | null>;
  readonly elapsed: { current: number };
  readonly finish: (id: number) => void;
}) {
  const { cue, arcs, preset, hasXp, reduced, light, label, elapsed, finish } = params;
  const cameraContext = useCamera();
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const targetLight = light?.current;
    if (!targetLight) return () => {};
    configurePointLight(targetLight, preset.lightColor, preset.lightDistance);
    return () => {
      resetPointLight(targetLight);
    };
  }, [light, preset.lightColor, preset.lightDistance]);

  useEffect(() => {
    if (reduced) return;
    cameraContext?.shake?.(preset.shake.intensity, preset.shake.durationMs);
    invalidate();
  }, [preset.shake.durationMs, preset.shake.intensity, reduced, cameraContext, invalidate]);

  useEffect(() => {
    if (!reduced) return () => {};
    const timer = window.setTimeout(
      () => {
        finish(cue.id);
      },
      hasXp ? 1800 : 900,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [cue.id, finish, hasXp, reduced]);

  useFrame((_, delta) => {
    if (reduced) return;
    updateCueFrame({
      cue,
      arcs,
      preset,
      hasXp,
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
}: {
  readonly cue: EventCue;
  readonly finish: (id: number) => void;
  readonly pooledLightRef?: React.RefObject<PointLight | null> | null;
}) {
  const ownLight = useRef<PointLight>(null);
  const activeLightRef = pooledLightRef === undefined ? ownLight : pooledLightRef;
  const elapsed = useRef(0);
  const label = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const preset = useMemo(() => resolveCombatVfxPreset(cue.kind), [cue.kind]);
  const arcs = useMemo(() => buildCueArcs(cue), [cue]);
  const hasXp = cue.xp !== undefined && cue.xp > 0;

  useEventCueLifecycle({
    cue,
    arcs,
    preset,
    hasXp,
    reduced,
    light: activeLightRef,
    label,
    elapsed,
    finish,
  });

  return (
    <group name={resolveGroupName(cue)}>
      {pooledLightRef === undefined && (
        <pointLight
          ref={ownLight}
          color={preset.lightColor}
          distance={preset.lightDistance}
          intensity={0}
        />
      )}
      {!reduced &&
        arcs.map((arc) => (
          <Arc key={arc.id} curve={arc.curve} elapsed={elapsed} start={arc.start} />
        ))}
      {!reduced && <CombatQuarksEffects kind={cue.kind} points={cue.points} reduced={reduced} />}
      {hasXp && (
        <Html
          position={[cue.points[0][0], 1.23, cue.points[0][2]]}
          center
          zIndexRange={[110, 90]}
          style={{ pointerEvents: "none" }}
        >
          <span ref={label} className={styles.xp}>
            +{cue.xp} XP
          </span>
        </Html>
      )}
    </group>
  );
}

export function EventEffectsLayer({
  cues,
  finish,
}: {
  readonly cues: readonly EventCue[];
  readonly finish: (id: number) => void;
}) {
  const lightSlot0 = useRef<PointLight>(null);
  const lightSlot1 = useRef<PointLight>(null);
  const poolRefs = useMemo(() => [lightSlot0, lightSlot1] as const, []);

  return (
    <group name="event-effects-layer">
      <pointLight ref={lightSlot0} color="#ff9340" distance={1} intensity={0} />
      <pointLight ref={lightSlot1} color="#ff9340" distance={1} intensity={0} />
      {cues.map((cue, index) => (
        <EventEffects
          key={cue.id}
          cue={cue}
          finish={finish}
          pooledLightRef={index < EVENT_LIGHT_POOL_SIZE ? poolRefs[index] : null}
        />
      ))}
    </group>
  );
}
