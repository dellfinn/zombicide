import { Html } from "../HtmlOverlay";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ProceduralResourcePool } from "./proceduralAssets";
import styles from "./survivors.module.css";
import type {
  ResolvedSurvivorVisualFlags,
  SurvivorLabelMode,
  SurvivorVisualState,
  WorldVec3,
  ZoneCrowdSummary,
} from "./types";

export interface SurvivorIndicatorsProps {
  readonly state: SurvivorVisualState;
  readonly flags: ResolvedSurvivorVisualFlags;
  readonly pool: ProceduralResourcePool;
  readonly labelMode: SurvivorLabelMode;
  readonly pulseFactor: number;
  readonly labelHeight?: number;
}

function syncSelectionMaterial(material: THREE.MeshBasicMaterial, isSelected: boolean): void {
  material.color.set(isSelected ? "#7de0d0" : "#f2d99b");
  material.opacity = isSelected ? 0.92 : 0.55;
}

function useIndicatorMaterials(isSelected: boolean, statusHaloColor: string | null) {
  const selectionMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#f2d99b",
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    [],
  );
  const activeMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#f2c15a",
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
    [],
  );
  const beaconMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#f4c862",
        emissive: "#f4c862",
        emissiveIntensity: 0.65,
        roughness: 0.3,
        metalness: 0.4,
      }),
    [],
  );

  useEffect(() => {
    syncSelectionMaterial(selectionMat, isSelected);
  }, [selectionMat, isSelected]);

  useEffect(() => {
    activeMat.color.set(statusHaloColor ?? "#f2c15a");
  }, [activeMat, statusHaloColor]);

  useEffect(
    () => () => {
      selectionMat.dispose();
      activeMat.dispose();
      beaconMat.dispose();
    },
    [selectionMat, activeMat, beaconMat],
  );

  return { selectionMat, activeMat, beaconMat };
}

function SurvivorStatusBars({ flags }: { readonly flags: ResolvedSurvivorVisualFlags }) {
  return (
    <div className={styles.barsRow}>
      <div
        className={styles.pipGroup}
        aria-label={`Vida ${flags.clampedHealth} de ${flags.safeMaxHealth}`}
      >
        {Array.from({ length: flags.safeMaxHealth }, (_, idx) => {
          const filled = idx < flags.clampedHealth;
          const pipClass = [
            styles.hpPip,
            filled ? (flags.isCritical ? styles.hpPipCritical : styles.hpPipFilled) : "",
          ]
            .filter(Boolean)
            .join(" ");
          return <span key={`hp-${idx}`} className={pipClass} />;
        })}
      </div>
      <div
        className={styles.pipGroup}
        aria-label={`Ações ${flags.clampedActions} de ${flags.safeMaxActions}`}
      >
        {Array.from({ length: flags.safeMaxActions }, (_, idx) => {
          const filled = idx < flags.clampedActions;
          const pipClass = [styles.apPip, filled ? styles.apPipFilled : ""]
            .filter(Boolean)
            .join(" ");
          return <span key={`ap-${idx}`} className={pipClass} />;
        })}
      </div>
    </div>
  );
}

function SurvivorNameplate({
  state,
  flags,
  labelHeight,
}: {
  readonly state: SurvivorVisualState;
  readonly flags: ResolvedSurvivorVisualFlags;
  readonly labelHeight: number;
}) {
  const nameplateClass = [
    styles.nameplate,
    state.isActiveTurn && !flags.isDefeated ? styles.nameplateActive : "",
    state.isSelected ? styles.nameplateSelected : "",
    flags.isDefeated ? styles.nameplateDefeated : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Html
      position={[0, labelHeight, 0]}
      center={false}
      zIndexRange={state.isActiveTurn ? [24, 15] : [10, 0]}
      className={styles.labelAnchor}
    >
      <div className={nameplateClass} title={state.name}>
        <div className={styles.headerRow}>
          <span className={styles.playerDot} style={{ backgroundColor: flags.baseRingColor }} />
          <span className={styles.shortTag}>{state.name}</span>
          {state.isActiveTurn && !flags.isDefeated && (
            <span className={styles.activeBadge}>VEZ</span>
          )}
          {flags.isDefeated && <span className={styles.defeatedTag}>KO</span>}
        </div>
        {!flags.isDefeated && <SurvivorStatusBars flags={flags} />}
      </div>
    </Html>
  );
}

function shouldRenderLabel(labelMode: SurvivorLabelMode, state: SurvivorVisualState): boolean {
  if (labelMode === "always") return true;
  if (labelMode === "selected-or-active") {
    return state.isSelected || state.isActiveTurn || Boolean(state.isHovered);
  }
  return labelMode === "hover" && Boolean(state.isHovered);
}

export function SurvivorIndicators({
  state,
  flags,
  pool,
  labelMode,
  pulseFactor,
  labelHeight = 1.08,
}: SurvivorIndicatorsProps) {
  const showSelectionRing = state.isSelected || Boolean(state.isHovered);
  const showActiveRing = state.isActiveTurn && !flags.isDefeated;
  const { selectionMat, activeMat, beaconMat } = useIndicatorMaterials(
    state.isSelected,
    flags.statusHaloColor,
  );
  const ringScale = 1 + pulseFactor * 0.08;
  const beaconY = labelHeight - 0.14 + pulseFactor * 0.08;

  return (
    <group name={`survivor-indicators-${state.entityId}`}>
      <mesh
        visible={showSelectionRing}
        geometry={pool.geometries.selectionRing}
        material={selectionMat}
        position={[0, 0.015, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <mesh
        visible={showActiveRing}
        geometry={pool.geometries.activeTurnRing}
        material={activeMat}
        position={[0, 0.018, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[ringScale, ringScale, 1]}
      />
      <mesh
        visible={showActiveRing}
        geometry={pool.geometries.activeBeacon}
        material={beaconMat}
        position={[0, beaconY, 0]}
        rotation={[0, pulseFactor * Math.PI, 0]}
      />
      {shouldRenderLabel(labelMode, state) && (
        <SurvivorNameplate state={state} flags={flags} labelHeight={labelHeight} />
      )}
    </group>
  );
}

export interface ZoneCrowdBadgeProps {
  readonly summary: ZoneCrowdSummary;
  readonly anchorPosition: WorldVec3;
  readonly onInspect?: (zoneId: string, summary: ZoneCrowdSummary) => void;
}

export function ZoneCrowdBadge({ summary, anchorPosition, onInspect }: ZoneCrowdBadgeProps) {
  if (!summary.isCrowded || summary.badgeText === null || summary.badgeText.length === 0)
    return null;

  return (
    <Html position={[anchorPosition[0], 1.28, anchorPosition[2]]} center zIndexRange={[15, 0]}>
      <button
        type="button"
        className={styles.crowdBadgeButton}
        onClick={(event) => {
          event.stopPropagation();
          onInspect?.(summary.zoneId, summary);
        }}
        title={`Zona ${summary.zoneId}: ${summary.totalCount} sobreviventes`}
      >
        <span>{summary.badgeText} na zona</span>
        {summary.overflowCount > 0 && (
          <span className={styles.crowdBadgeOverflow}>(+{summary.overflowCount})</span>
        )}
      </button>
    </Html>
  );
}
