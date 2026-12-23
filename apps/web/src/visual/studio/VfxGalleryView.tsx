import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointLight } from "three";
import {
  VfxParticlePool,
  VfxSignatureMesh,
  ZOMBIE_IMPACT_PROFILES,
  getVfxCatalogList,
  resolveVfxRecipe,
  type VfxCategory,
  type VfxEffectId,
  type VfxPoolStats,
  type VfxQualityTier,
  type VfxRecipe,
  type VfxZombieClass,
} from "../effects";
import { createVigiliaWebGpuRenderer, resolveR3fCanvas } from "../renderer/webgpuRenderer";
import { StudioCanvasErrorBoundary } from "./viewport/StudioCanvasErrorBoundary";
import styles from "./VfxGalleryView.module.css";

interface GalleryActiveEffect {
  readonly key: number;
  readonly recipe: VfxRecipe;
  readonly target: readonly [number, number, number];
  readonly origin: readonly [number, number, number];
  readonly elapsedRef: { current: number };
}

interface VfxGalleryTelemetry {
  readonly phase: "idle" | "anticipation" | "impact" | "dissipation";
  readonly elapsedSec: number;
  readonly stats: VfxPoolStats;
}

const ORIGIN_POS: readonly [number, number, number] = [0, 0, 1.85];
const TARGET_POS: readonly [number, number, number] = [0, 0, -0.55];

const CATEGORY_TABS: readonly { readonly id: "all" | VfxCategory; readonly label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "melee", label: "Corpo a Corpo" },
  { id: "ranged", label: "Distância" },
  { id: "magic", label: "Magia" },
  { id: "enchantment", label: "Encantamentos" },
  { id: "dragon_fire", label: "Dragão" },
  { id: "defense", label: "Defesa" },
  { id: "death", label: "Mortes" },
  { id: "environment", label: "Ambiente" },
];

const ZOMBIE_CLASSES: readonly VfxZombieClass[] = [
  "walker",
  "runner",
  "fatty",
  "abomination",
  "necromancer",
];

const SPEED_OPTIONS = [0.25, 0.5, 1] as const;
const QUALITY_OPTIONS: readonly VfxQualityTier[] = ["low", "medium", "high"];

function createGalleryRenderer(defaultProps: { readonly canvas: HTMLCanvasElement | EventTarget }) {
  return createVigiliaWebGpuRenderer({
    canvas: resolveR3fCanvas(defaultProps.canvas),
    antialias: true,
    alpha: true,
    shadows: true,
  });
}

function resolveCurrentPhase(
  elapsedSec: number,
  recipe: VfxRecipe,
): VfxGalleryTelemetry["phase"] {
  if (elapsedSec <= 0 || elapsedSec >= recipe.durationSec) return "idle";
  if (elapsedSec < recipe.timing.anticipationSec) return "anticipation";
  if (elapsedSec < recipe.timing.anticipationSec + recipe.timing.impactSec) return "impact";
  return "dissipation";
}

function VfxGalleryStage({
  recipe,
  zombieClass,
  quality,
  playbackSpeed,
  triggerVersion,
  stressVersion,
  onTelemetry,
}: {
  readonly recipe: VfxRecipe;
  readonly zombieClass: VfxZombieClass;
  readonly quality: VfxQualityTier;
  readonly playbackSpeed: number;
  readonly triggerVersion: number;
  readonly stressVersion: number;
  readonly onTelemetry: (t: VfxGalleryTelemetry) => void;
}) {
  const pool = useMemo(() => new VfxParticlePool(quality), [quality]);
  const [activeEffects, setActiveEffects] = useState<readonly GalleryActiveEffect[]>([]);
  const lightRef = useRef<PointLight>(null);
  const serialRef = useRef(1);
  const lastTelemetryRef = useRef(0);
  const primaryElapsedRef = useRef(0);
  const onTelemetryRef = useRef(onTelemetry);

  useEffect(() => {
    onTelemetryRef.current = onTelemetry;
  }, [onTelemetry]);

  useEffect(
    () => () => {
      pool.dispose();
    },
    [pool],
  );

  useEffect(() => {
    if (triggerVersion <= 0) return;
    const key = ++serialRef.current;
    primaryElapsedRef.current = 0;
    pool.spawnRecipe({
      recipe,
      target: TARGET_POS,
      origin: ORIGIN_POS,
      zombieClass,
      seed: key * 41,
      quality,
    });
    const nextItem: GalleryActiveEffect = {
      key,
      recipe,
      target: TARGET_POS,
      origin: ORIGIN_POS,
      elapsedRef: { current: 0 },
    };
    setActiveEffects([nextItem]);
  }, [triggerVersion, recipe, zombieClass, quality, pool]);

  useEffect(() => {
    if (stressVersion <= 0) return;
    const items: GalleryActiveEffect[] = [];
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const target: readonly [number, number, number] = [
        Math.cos(ang) * 1.45,
        0,
        Math.sin(ang) * 1.25 - 0.3,
      ];
      const key = ++serialRef.current;
      pool.spawnRecipe({
        recipe,
        target,
        origin: ORIGIN_POS,
        zombieClass,
        seed: key * 67 + i,
        quality,
      });
      items.push({
        key,
        recipe,
        target,
        origin: ORIGIN_POS,
        elapsedRef: { current: 0 },
      });
    }
    primaryElapsedRef.current = 0;
    setActiveEffects(items);
  }, [stressVersion, recipe, zombieClass, quality, pool]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05) * playbackSpeed;
    pool.update(dt);

    let maxLight = 0;
    let expiredAny = false;
    for (const item of activeEffects) {
      item.elapsedRef.current += dt;
      if (item.elapsedRef.current >= item.recipe.durationSec + 0.15) {
        expiredAny = true;
      } else {
        const u = Math.min(1, item.elapsedRef.current / Math.max(0.1, item.recipe.durationSec));
        maxLight = Math.max(maxLight, (1 - u) * (1 - u) * item.recipe.lightIntensity);
      }
    }
    if (activeEffects.length > 0) {
      primaryElapsedRef.current = activeEffects[0].elapsedRef.current;
    }
    if (expiredAny) {
      setActiveEffects((prev) =>
        prev.filter((item) => item.elapsedRef.current < item.recipe.durationSec + 0.15),
      );
    }

    if (lightRef.current) {
      lightRef.current.color.set(recipe.lightColor);
      lightRef.current.distance = recipe.lightDistance;
      lightRef.current.intensity = maxLight;
    }

    const now = state.clock.elapsedTime;
    if (now - lastTelemetryRef.current >= 0.08) {
      lastTelemetryRef.current = now;
      onTelemetryRef.current({
        phase: resolveCurrentPhase(primaryElapsedRef.current, recipe),
        elapsedSec: primaryElapsedRef.current,
        stats: pool.getStats(),
      });
    }
  });

  const targetRadius =
    zombieClass === "abomination" ? 0.56 : zombieClass === "fatty" ? 0.44 : 0.34;
  const targetHeight =
    zombieClass === "abomination" ? 1.55 : zombieClass === "fatty" ? 1.18 : 1.05;

  return (
    <>
      <ambientLight intensity={0.72} color="#c8d2e2" />
      <directionalLight position={[4, 7, 5]} intensity={1.55} color="#ffe8cc" castShadow />
      <directionalLight position={[-4, 5, -4]} intensity={0.85} color="#8ab2e8" />
      <pointLight ref={lightRef} position={[TARGET_POS[0], 0.72, TARGET_POS[2]]} intensity={0} />

      <gridHelper args={[12, 24, "#8e7448", "#3a3126"]} position={[0, 0.002, 0]} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial color="#211b15" roughness={0.88} metalness={0.08} />
      </mesh>

      {/* Attacker pedestal */}
      <group position={[ORIGIN_POS[0], 0, ORIGIN_POS[2]]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[0.34, 0.38, 0.08, 24]} />
          <meshStandardMaterial color="#2c4464" roughness={0.55} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0.52, 0]} castShadow>
          <capsuleGeometry args={[0.16, 0.56, 6, 12]} />
          <meshStandardMaterial color="#3d5c82" roughness={0.62} metalness={0.2} />
        </mesh>
      </group>

      {/* Target zombie silhouette pedestal */}
      <group position={[TARGET_POS[0], 0, TARGET_POS[2]]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[targetRadius, targetRadius * 1.08, 0.08, 24]} />
          <meshStandardMaterial color="#592622" roughness={0.6} metalness={0.22} />
        </mesh>
        <mesh position={[0, targetHeight * 0.5 + 0.08, 0]} castShadow>
          <capsuleGeometry args={[targetRadius * 0.55, targetHeight * 0.55, 6, 12]} />
          <meshStandardMaterial color="#4f5746" roughness={0.82} metalness={0.08} />
        </mesh>
      </group>

      <primitive object={pool.root} />

      {activeEffects.map((item) => (
        <VfxSignatureMesh
          key={item.key}
          recipe={item.recipe}
          target={item.target}
          origin={item.origin}
          elapsedRef={item.elapsedRef}
        />
      ))}

      <OrbitControls
        makeDefault
        target={[0, 0.65, 0.3]}
        minDistance={1.6}
        maxDistance={12}
        maxPolarAngle={Math.PI * 0.48}
      />
    </>
  );
}

declare global {
  interface Window {
    __VFX_GALLERY__?: {
      readonly select: (id: VfxEffectId) => void;
      readonly trigger: () => void;
      readonly setZombieClass: (cls: VfxZombieClass) => void;
      readonly setSpeed: (speed: 0.25 | 0.5 | 1) => void;
      readonly stressTest: () => void;
      readonly getState: () => {
        readonly selectedId: VfxEffectId;
        readonly zombieClass: VfxZombieClass;
        readonly quality: VfxQualityTier;
        readonly telemetry: VfxGalleryTelemetry;
        readonly catalogCount: number;
      };
    };
  }
}

export function VfxGalleryView() {
  const allRecipes = useMemo(() => getVfxCatalogList(), []);
  const [category, setCategory] = useState<"all" | VfxCategory>("all");
  const [selectedId, setSelectedId] = useState<VfxEffectId>("melee_sword_slash");
  const [zombieClass, setZombieClass] = useState<VfxZombieClass>("walker");
  const [quality, setQuality] = useState<VfxQualityTier>("high");
  const [playbackSpeed, setPlaybackSpeed] = useState<0.25 | 0.5 | 1>(1);
  const [autoLoop, setAutoLoop] = useState(true);
  const [triggerVersion, setTriggerVersion] = useState(1);
  const [stressVersion, setStressVersion] = useState(0);
  const [telemetry, setTelemetry] = useState<VfxGalleryTelemetry>({
    phase: "idle",
    elapsedSec: 0,
    stats: {
      activeParticles: 0,
      totalCapacity: 2048,
      activeByChannel: { spark_add: 0, blood_norm: 0, smoke_norm: 0, arcane_add: 0 },
    },
  });

  const selectedRecipe = useMemo(() => resolveVfxRecipe(selectedId), [selectedId]);
  const filteredRecipes = useMemo(
    () => (category === "all" ? allRecipes : allRecipes.filter((r) => r.category === category)),
    [allRecipes, category],
  );

  const handleSelect = useCallback((id: VfxEffectId) => {
    setSelectedId(id);
    setTriggerVersion((v) => v + 1);
  }, []);

  const handleTrigger = useCallback(() => {
    setTriggerVersion((v) => v + 1);
  }, []);

  const handleStress = useCallback(() => {
    setStressVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!autoLoop) return () => {};
    const intervalMs = Math.max(
      950,
      Math.round(((selectedRecipe.durationSec + 0.55) * 1000) / playbackSpeed),
    );
    const timer = window.setInterval(() => {
      setTriggerVersion((v) => v + 1);
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [autoLoop, selectedRecipe.durationSec, playbackSpeed]);

  useEffect(() => {
    window.__VFX_GALLERY__ = {
      select: handleSelect,
      trigger: handleTrigger,
      setZombieClass,
      setSpeed: setPlaybackSpeed,
      stressTest: handleStress,
      getState: () => ({
        selectedId,
        zombieClass,
        quality,
        telemetry,
        catalogCount: allRecipes.length,
      }),
    };
    return () => {
      delete window.__VFX_GALLERY__;
    };
  }, [
    handleSelect,
    handleTrigger,
    handleStress,
    selectedId,
    zombieClass,
    quality,
    telemetry,
    allRecipes.length,
  ]);

  return (
    <section className={styles.shell} aria-label="Galeria AAA de Efeitos Visuais 3D">
      <aside className={styles.panel} aria-label="Catálogo de VFX">
        <h2 className={styles.sectionTitle}>Catálogo VFX ({allRecipes.length})</h2>
        <div className={styles.filterRow}>
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`${styles.pill} ${category === tab.id ? styles.pillActive : ""}`}
              onClick={() => {
                setCategory(tab.id);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className={styles.list}>
          {filteredRecipes.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`${styles.itemBtn} ${selectedId === entry.id ? styles.itemBtnActive : ""}`}
              onClick={() => {
                handleSelect(entry.id);
              }}
            >
              <span className={styles.itemLabel}>{entry.label}</span>
              <span className={styles.itemSub}>{entry.subtitle}</span>
            </button>
          ))}
        </div>
      </aside>

      <div className={styles.stageWrap}>
        <div className={styles.hudTop}>
          <div className={styles.hudCard}>
            <div className={styles.hudTitle}>{selectedRecipe.label}</div>
            <div className={styles.hudSub}>
              {selectedRecipe.id} · Assinatura: {selectedRecipe.signature} · Dano:{" "}
              {selectedRecipe.damageType}
            </div>
          </div>
          <div className={styles.hudCard}>
            <div className={styles.hudTitle}>
              Pool: {telemetry.stats.activeParticles} / {telemetry.stats.totalCapacity}
            </div>
            <div className={styles.hudSub}>
              Alvo: {ZOMBIE_IMPACT_PROFILES[zombieClass].label} · Qualidade: {quality.toUpperCase()}
            </div>
          </div>
        </div>

        <StudioCanvasErrorBoundary>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [2.85, 2.35, 3.35], fov: 40, near: 0.05, far: 60 }}
            gl={createGalleryRenderer}
          >
            <VfxGalleryStage
              recipe={selectedRecipe}
              zombieClass={zombieClass}
              quality={quality}
              playbackSpeed={playbackSpeed}
              triggerVersion={triggerVersion}
              stressVersion={stressVersion}
              onTelemetry={setTelemetry}
            />
          </Canvas>
        </StudioCanvasErrorBoundary>
      </div>

      <aside className={styles.panel} aria-label="Controles e Telemetria VFX">
        <h2 className={styles.sectionTitle}>Execução & 3 Fases</h2>
        <div className={styles.actionRow}>
          <button type="button" className={styles.btnPrimary} onClick={handleTrigger}>
            Disparar VFX
          </button>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => {
              setAutoLoop((v) => !v);
            }}
          >
            Loop: {autoLoop ? "ON" : "OFF"}
          </button>
        </div>
        <button type="button" className={styles.btnSecondary} onClick={handleStress}>
          Teste de Stress (8× Simultâneos)
        </button>

        <div className={styles.phaseBar}>
          <div
            className={`${styles.phaseChip} ${telemetry.phase === "anticipation" ? styles.phaseChipActive : ""}`}
          >
            Antecipação
            <br />
            {Math.round(selectedRecipe.timing.anticipationSec * 1000)}ms
          </div>
          <div
            className={`${styles.phaseChip} ${telemetry.phase === "impact" ? styles.phaseChipActive : ""}`}
          >
            Impacto
            <br />
            {Math.round(selectedRecipe.timing.impactSec * 1000)}ms
          </div>
          <div
            className={`${styles.phaseChip} ${telemetry.phase === "dissipation" ? styles.phaseChipActive : ""}`}
          >
            Dissipação
            <br />
            {Math.round(selectedRecipe.timing.dissipationSec * 1000)}ms
          </div>
        </div>

        <h2 className={styles.sectionTitle}>Classe de Zumbi Alvo</h2>
        <div className={styles.filterRow}>
          {ZOMBIE_CLASSES.map((cls) => (
            <button
              key={cls}
              type="button"
              className={`${styles.pill} ${zombieClass === cls ? styles.pillActive : ""}`}
              onClick={() => {
                setZombieClass(cls);
                setTriggerVersion((v) => v + 1);
              }}
            >
              {ZOMBIE_IMPACT_PROFILES[cls].label}
            </button>
          ))}
        </div>

        <h2 className={styles.sectionTitle}>Velocidade & Qualidade</h2>
        <div className={styles.filterRow}>
          {SPEED_OPTIONS.map((spd) => (
            <button
              key={spd}
              type="button"
              className={`${styles.pill} ${playbackSpeed === spd ? styles.pillActive : ""}`}
              onClick={() => {
                setPlaybackSpeed(spd);
              }}
            >
              {spd}x
            </button>
          ))}
          {QUALITY_OPTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className={`${styles.pill} ${quality === q ? styles.pillActive : ""}`}
              onClick={() => {
                setQuality(q);
                setTriggerVersion((v) => v + 1);
              }}
            >
              {q.toUpperCase()}
            </button>
          ))}
        </div>

        <h2 className={styles.sectionTitle}>Telemetria da Receita</h2>
        <div className={styles.statGrid}>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Duração Total</span>
            <span className={styles.statValue}>{selectedRecipe.durationSec.toFixed(2)}s</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Camera Shake</span>
            <span className={styles.statValue}>
              {selectedRecipe.shake.intensity.toFixed(2)} · {selectedRecipe.shake.durationMs}ms
            </span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Luz Dinâmica</span>
            <span className={styles.statValue}>
              {selectedRecipe.lightIntensity.toFixed(1)} ({selectedRecipe.lightColor})
            </span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Reação de Sangue</span>
            <span className={styles.statValue}>
              {selectedRecipe.hasBloodReaction ? `${selectedRecipe.bloodScale}x` : "Nenhuma"}
            </span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Sparks / Arcano</span>
            <span className={styles.statValue}>
              {telemetry.stats.activeByChannel.spark_add} /{" "}
              {telemetry.stats.activeByChannel.arcane_add}
            </span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Sangue / Fumaça</span>
            <span className={styles.statValue}>
              {telemetry.stats.activeByChannel.blood_norm} /{" "}
              {telemetry.stats.activeByChannel.smoke_norm}
            </span>
          </div>
        </div>
      </aside>
    </section>
  );
}
