import { Html } from "../../HtmlOverlay";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { NavigationResourcePool } from "../resources";
import {
  NAVIGATION_LAYER_Y,
  type LineOfSightOverlayVisual,
  type NavigationTheme,
  type PathOverlayVisual,
  type WorldVec3,
} from "../types";

export interface PathAndLosOverlayProps {
  readonly path: PathOverlayVisual | null;
  readonly lineOfSight: LineOfSightOverlayVisual | null;
  readonly pool: NavigationResourcePool;
  readonly theme: NavigationTheme;
  readonly showCostBadge?: boolean;
}

function PathCostBadge({
  path,
  endPoint,
  theme,
}: {
  readonly path: PathOverlayVisual;
  readonly endPoint: WorldVec3;
  readonly theme: NavigationTheme;
}) {
  return (
    <Html
      position={[endPoint[0], NAVIGATION_LAYER_Y.MARKER_AND_DOOR + 0.04, endPoint[2]]}
      center
      zIndexRange={[20, 0]}
      style={{ pointerEvents: "none", userSelect: "none" }}
    >
      <div
        aria-label={`Rota: ${path.distance} zonas, custo ${path.totalCost} ações`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "5px",
          padding: "3px 7px",
          borderRadius: "4px",
          background: theme.colors.panelBg,
          border: `1px solid ${path.color}`,
          color: theme.colors.textPrimary,
          fontSize: "11px",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        {theme.showAccessibilitySymbols && (
          <span style={{ color: path.color }}>{path.cue.glyph}</span>
        )}
        <span>{path.reachable ? `Custo: ${path.totalCost} PA` : "Inacessível"}</span>
      </div>
    </Html>
  );
}

function LosBlockedBadge({
  lineOfSight,
  theme,
}: {
  readonly lineOfSight: LineOfSightOverlayVisual;
  readonly theme: NavigationTheme;
}) {
  return (
    <Html center style={{ pointerEvents: "none", userSelect: "none" }}>
      <div
        aria-label={lineOfSight.blockedReason ?? lineOfSight.cue.ariaLabel}
        style={{
          padding: "2px 6px",
          borderRadius: "4px",
          background: theme.colors.panelBg,
          border: `1px solid ${lineOfSight.color}`,
          color: theme.colors.textPrimary,
          fontSize: "11px",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ color: lineOfSight.color, marginRight: 4 }}>{lineOfSight.cue.glyph}</span>
        <span>Sem visão</span>
      </div>
    </Html>
  );
}

function usePathAndLosLines(
  path: PathOverlayVisual | null,
  lineOfSight: LineOfSightOverlayVisual | null,
  pool: NavigationResourcePool,
  theme: NavigationTheme,
) {
  const pathLineObject = useMemo(() => {
    if (!path || path.points.length < 2) return null;
    return new THREE.Line(
      pool.getPolylineGeometry("nav-path", path.points),
      pool.getLineMaterial(path.color, theme.opacity.path),
    );
  }, [path, pool, theme.opacity.path]);

  const losLineObject = useMemo(() => {
    if (!lineOfSight || lineOfSight.points.length < 2) return null;
    return new THREE.Line(
      pool.getPolylineGeometry("nav-los", lineOfSight.points),
      pool.getLineMaterial(lineOfSight.color, theme.opacity.los),
    );
  }, [lineOfSight, pool, theme.opacity.los]);

  return { pathLineObject, losLineObject };
}

/**
 * Renderiza a visualização de caminho (`PathResult`), nós de passo, indicador de custo
 * e feixe de linha de visão (`LineOfSightResult`) em `Y ∈ [0.046, 0.056]`.
 */
export function PathAndLosOverlay({
  path,
  lineOfSight,
  pool,
  theme,
  showCostBadge = true,
}: PathAndLosOverlayProps) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  });

  const { pathLineObject, losLineObject } = usePathAndLosLines(path, lineOfSight, pool, theme);
  const stepNodeGeom = pool.getUnitCircleGeometry(0.18);
  const blockRingGeom = pool.getUnitRingGeometry(0.24, 0.34);
  const pathEndPoint = path && path.points.length > 0 ? (path.points.at(-1) ?? null) : null;

  return (
    <group name="navigation-path-and-los">
      {pathLineObject && <primitive object={pathLineObject} />}
      {path?.points.map((pt, index) => (
        <mesh
          key={`path-step-${path.zoneIds[index] ?? index}`}
          position={[pt[0], NAVIGATION_LAYER_Y.PATH_AND_LOS + 0.002, pt[2]]}
          geometry={stepNodeGeom}
          material={pool.getFillMaterial(path.color, theme.opacity.path)}
          raycast={() => {}}
        />
      ))}
      {showCostBadge && path && pathEndPoint && (
        <PathCostBadge path={path} endPoint={pathEndPoint} theme={theme} />
      )}
      {losLineObject && <primitive object={losLineObject} />}
      {lineOfSight && !lineOfSight.visible && lineOfSight.blockedPoint && (
        <group position={lineOfSight.blockedPoint}>
          <mesh
            geometry={blockRingGeom}
            material={pool.getFillMaterial(lineOfSight.color, theme.opacity.los)}
            raycast={() => {}}
          />
          {showCostBadge && <LosBlockedBadge lineOfSight={lineOfSight} theme={theme} />}
        </group>
      )}
    </group>
  );
}
